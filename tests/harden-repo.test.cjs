/**
 * GSD Tools Tests — harden-repo
 *
 * Tests branch protection audit and merge logic.
 * Pure-function tests (buildGapTable, mergePolicy) use fabricated GitHub API
 * response objects — no gh CLI mocking needed.
 */

'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { runGsdTools } = require('./helpers.cjs');
const {
  STANDARD_POLICY,
  buildGapTable,
  mergePolicy,
  applyFix,
  formatGapTable,
} = require('../get-shit-done/bin/lib/harden-repo.cjs');

// ─── Fixtures: GitHub GET response shapes ─────────────────────────────────────

/**
 * A fully-compliant GET response — matches STANDARD_POLICY exactly.
 */
function makeCompliantResponse() {
  return {
    required_pull_request_reviews: {
      required_approving_review_count: 0,
      dismiss_stale_reviews: false,
      require_code_owner_reviews: false,
      url: 'https://api.github.com/repos/owner/repo/branches/main/protection/required_pull_request_reviews',
    },
    required_status_checks: {
      strict: true,
      contexts: ['test ubuntu-latest/20', 'test ubuntu-latest/22', 'test macos-latest/22', 'governance'],
      url: 'https://api.github.com/repos/owner/repo/branches/main/protection/required_status_checks',
    },
    enforce_admins: { enabled: false, url: 'https://api.github.com/repos/owner/repo/branches/main/protection/enforce_admins' },
    restrictions: null,
    allow_force_pushes: { enabled: false },
    allow_deletions: { enabled: false },
    required_linear_history: { enabled: false },
  };
}

/**
 * A non-compliant GET response — several settings wrong.
 */
function makeNonCompliantResponse() {
  return {
    required_pull_request_reviews: {
      required_approving_review_count: 2,
      dismiss_stale_reviews: true,
      require_code_owner_reviews: true,
      url: 'https://api.github.com/repos/owner/repo/branches/main/protection/required_pull_request_reviews',
    },
    required_status_checks: {
      strict: false,
      contexts: ['ci/build'],
      url: 'https://api.github.com/repos/owner/repo/branches/main/protection/required_status_checks',
    },
    enforce_admins: { enabled: true, url: 'https://api.github.com/repos/owner/repo/branches/main/protection/enforce_admins' },
    restrictions: null,
    allow_force_pushes: { enabled: true },
    allow_deletions: { enabled: false },
    required_linear_history: { enabled: true },
  };
}

/**
 * Partial protection: status checks only, no PR reviews.
 */
function makeStatusChecksOnlyResponse() {
  return {
    required_pull_request_reviews: null,
    required_status_checks: {
      strict: true,
      contexts: ['test'],
    },
    enforce_admins: { enabled: false },
    restrictions: null,
    allow_force_pushes: { enabled: false },
    allow_deletions: { enabled: false },
    required_linear_history: { enabled: false },
  };
}

// ─── STANDARD_POLICY shape ────────────────────────────────────────────────────

describe('STANDARD_POLICY', () => {
  test('has all required top-level keys', () => {
    const required = [
      'required_pull_request_reviews',
      'required_status_checks',
      'enforce_admins',
      'restrictions',
      'allow_force_pushes',
      'allow_deletions',
      'required_linear_history',
    ];
    for (const key of required) {
      assert.ok(key in STANDARD_POLICY, `missing key: ${key}`);
    }
  });

  test('required_approving_review_count is 0', () => {
    assert.strictEqual(
      STANDARD_POLICY.required_pull_request_reviews.required_approving_review_count,
      0,
      'single-dev repos need 0 approvals to force PR path without human gate',
    );
  });

  test('enforce_admins is false', () => {
    assert.strictEqual(STANDARD_POLICY.enforce_admins, false);
  });

  test('restrictions is null', () => {
    assert.strictEqual(STANDARD_POLICY.restrictions, null);
  });

  test('force pushes are blocked', () => {
    assert.strictEqual(STANDARD_POLICY.allow_force_pushes, false);
  });

  test('deletions are blocked', () => {
    assert.strictEqual(STANDARD_POLICY.allow_deletions, false);
  });

  test('contexts sentinel is __PRESERVE_EXISTING__', () => {
    assert.strictEqual(
      STANDARD_POLICY.required_status_checks.contexts,
      '__PRESERVE_EXISTING__',
      'sentinel tells merge logic to keep existing contexts',
    );
  });

  test('strict status checks enabled', () => {
    assert.strictEqual(STANDARD_POLICY.required_status_checks.strict, true);
  });
});

// ─── buildGapTable ────────────────────────────────────────────────────────────

describe('buildGapTable', () => {
  test('fully compliant response yields all PASS', () => {
    const result = buildGapTable(makeCompliantResponse(), STANDARD_POLICY);
    assert.strictEqual(result.allPass, true, 'all settings should pass');
    assert.strictEqual(result.passCount, result.totalCount, 'passCount should equal totalCount');
    for (const gap of result.gaps) {
      assert.strictEqual(gap.pass, true, `${gap.setting} should pass, got expected=${gap.expected} actual=${gap.actual}`);
    }
  });

  test('null protection (no protection) yields mostly FAIL', () => {
    const result = buildGapTable(null, STANDARD_POLICY);
    assert.strictEqual(result.allPass, false, 'no protection should fail overall');
    // restrictions: null matches policy null, so 1 pass is expected
    assert.ok(result.passCount <= 1, `at most 1 setting should pass (restrictions=null), got ${result.passCount}`);
    assert.ok(result.totalCount > 0, 'should check multiple settings');
    assert.ok(result.totalCount - result.passCount >= 9, 'at least 9 settings should fail when unprotected');
  });

  test('non-compliant response yields mixed PASS/FAIL', () => {
    const result = buildGapTable(makeNonCompliantResponse(), STANDARD_POLICY);
    assert.strictEqual(result.allPass, false, 'non-compliant should not all pass');
    assert.ok(result.passCount > 0, 'some settings should still pass');
    assert.ok(result.passCount < result.totalCount, 'some settings should fail');
  });

  test('enforce_admins: { enabled: true } is stricter than policy and passes', () => {
    const response = makeCompliantResponse();
    response.enforce_admins = { enabled: true };
    const result = buildGapTable(response, STANDARD_POLICY);
    const enforceGap = result.gaps.find(g => g.setting === 'enforce_admins');
    assert.ok(enforceGap, 'should have enforce_admins gap entry');
    assert.strictEqual(enforceGap.pass, true, 'enforce_admins=true exceeds policy false');
    assert.strictEqual(enforceGap.actual, true, 'actual should be extracted from .enabled');
  });

  test('settings stricter than the policy are compliant', () => {
    const response = makeCompliantResponse();
    response.required_pull_request_reviews.required_approving_review_count = 2;
    response.required_pull_request_reviews.dismiss_stale_reviews = true;
    response.required_pull_request_reviews.require_code_owner_reviews = true;
    response.required_linear_history = { enabled: true };
    response.restrictions = { users: [{ login: 'admin' }], teams: [], apps: [] };
    assert.strictEqual(buildGapTable(response, STANDARD_POLICY).allPass, true);
  });

  test('what --fix produces from a stricter repo audits as compliant', () => {
    // Round trip: the PUT payload, read back in GET shape, must pass the audit.
    const { payload } = mergePolicy(makeNonCompliantResponse(), STANDARD_POLICY);
    const readBack = {
      ...payload,
      enforce_admins: { enabled: payload.enforce_admins },
      allow_force_pushes: { enabled: payload.allow_force_pushes },
      allow_deletions: { enabled: payload.allow_deletions },
      required_linear_history: { enabled: payload.required_linear_history },
    };
    const result = buildGapTable(readBack, STANDARD_POLICY);
    assert.deepStrictEqual(result.gaps.filter(g => !g.pass), []);
  });

  test('allow_force_pushes: { enabled: true } detected as FAIL', () => {
    const response = makeCompliantResponse();
    response.allow_force_pushes = { enabled: true };
    const result = buildGapTable(response, STANDARD_POLICY);
    const forceGap = result.gaps.find(g => g.setting === 'allow_force_pushes');
    assert.ok(forceGap, 'should have allow_force_pushes gap entry');
    assert.strictEqual(forceGap.pass, false, 'force_pushes=true should fail');
  });

  test('status checks only (no PR reviews) flags PR reviews as FAIL', () => {
    const result = buildGapTable(makeStatusChecksOnlyResponse(), STANDARD_POLICY);
    const prExists = result.gaps.find(g => g.setting === 'required_pull_request_reviews (exists)');
    assert.ok(prExists, 'should check PR reviews existence');
    assert.strictEqual(prExists.pass, false, 'missing PR reviews should fail');

    const statusExists = result.gaps.find(g => g.setting === 'required_status_checks (exists)');
    assert.ok(statusExists, 'should check status checks existence');
    assert.strictEqual(statusExists.pass, true, 'status checks present should pass');
  });

  test('gap table has consistent shape', () => {
    const result = buildGapTable(makeCompliantResponse(), STANDARD_POLICY);
    assert.ok(Array.isArray(result.gaps), 'gaps should be array');
    assert.ok(typeof result.allPass === 'boolean', 'allPass should be boolean');
    assert.ok(typeof result.passCount === 'number', 'passCount should be number');
    assert.ok(typeof result.totalCount === 'number', 'totalCount should be number');
    for (const gap of result.gaps) {
      assert.ok('setting' in gap, 'gap should have setting');
      assert.ok('expected' in gap, 'gap should have expected');
      assert.ok('actual' in gap, 'gap should have actual');
      assert.ok('pass' in gap, 'gap should have pass');
    }
  });
});

// ─── mergePolicy ──────────────────────────────────────────────────────────────

describe('mergePolicy', () => {
  test('preserves existing contexts when sentinel is __PRESERVE_EXISTING__', () => {
    const current = makeCompliantResponse();
    const { payload } = mergePolicy(current, STANDARD_POLICY);
    assert.deepStrictEqual(
      payload.required_status_checks.contexts,
      ['test ubuntu-latest/20', 'test ubuntu-latest/22', 'test macos-latest/22', 'governance'],
      'should preserve the 4 existing status check contexts',
    );
  });

  test('preserves contexts from checks array (newer API format)', () => {
    const current = makeCompliantResponse();
    // Newer API returns checks instead of contexts
    current.required_status_checks = {
      strict: true,
      contexts: [],
      checks: [
        { context: 'ci/build', app_id: null },
        { context: 'ci/test', app_id: null },
      ],
    };
    const { payload, warnings } = mergePolicy(current, STANDARD_POLICY);
    // GET reports "any app" as app_id null; PUT spells it -1.
    assert.deepStrictEqual(
      payload.required_status_checks.checks,
      [{ context: 'ci/build', app_id: -1 }, { context: 'ci/test', app_id: -1 }],
      'should keep the checks array',
    );
    assert.ok(!('contexts' in payload.required_status_checks), 'PUT takes checks or contexts, not both');
    assert.deepStrictEqual(warnings, []);
  });

  test('null current produces valid PUT payload from policy alone', () => {
    const { payload, warnings } = mergePolicy(null, STANDARD_POLICY);

    assert.ok(payload.required_pull_request_reviews, 'should have PR reviews');
    assert.strictEqual(
      payload.required_pull_request_reviews.required_approving_review_count,
      0,
    );
    assert.ok(payload.required_status_checks, 'should have status checks');
    assert.strictEqual(payload.required_status_checks.strict, true);
    assert.deepStrictEqual(payload.required_status_checks.contexts, [], 'no contexts to preserve');
    assert.ok(warnings.length > 0, 'should warn about empty contexts');
  });

  test('PUT payload has flat booleans (not nested .enabled)', () => {
    const current = makeCompliantResponse();
    const { payload } = mergePolicy(current, STANDARD_POLICY);

    // PUT format uses flat booleans, not { enabled: bool }
    assert.strictEqual(typeof payload.enforce_admins, 'boolean', 'enforce_admins should be flat boolean');
    assert.strictEqual(typeof payload.allow_force_pushes, 'boolean', 'allow_force_pushes should be flat boolean');
    assert.strictEqual(typeof payload.allow_deletions, 'boolean', 'allow_deletions should be flat boolean');
    assert.strictEqual(typeof payload.required_linear_history, 'boolean', 'required_linear_history should be flat boolean');
  });

  test('payload has all required top-level keys for PUT', () => {
    const current = makeCompliantResponse();
    const { payload } = mergePolicy(current, STANDARD_POLICY);

    const required = [
      'required_pull_request_reviews',
      'required_status_checks',
      'enforce_admins',
      'restrictions',
      'allow_force_pushes',
      'allow_deletions',
      'required_linear_history',
    ];
    for (const key of required) {
      assert.ok(key in payload, `PUT payload missing key: ${key}`);
    }
  });

  test('empty contexts triggers warning', () => {
    const current = makeCompliantResponse();
    current.required_status_checks.contexts = [];
    const { warnings } = mergePolicy(current, STANDARD_POLICY);
    assert.ok(warnings.length > 0, 'should warn when no contexts found');
    assert.ok(warnings[0].includes('No existing status check contexts'), 'warning should mention missing contexts');
  });

  test('policy tightens weaker settings and never loosens stricter ones', () => {
    const current = makeNonCompliantResponse();
    const { payload } = mergePolicy(current, STANDARD_POLICY);

    // Weaker than policy: raised to the policy.
    assert.strictEqual(payload.required_status_checks.strict, true);
    assert.strictEqual(payload.allow_force_pushes, false);
    // Stricter than policy: kept.
    assert.strictEqual(payload.required_pull_request_reviews.required_approving_review_count, 2);
    assert.strictEqual(payload.required_pull_request_reviews.dismiss_stale_reviews, true);
    assert.strictEqual(payload.required_pull_request_reviews.require_code_owner_reviews, true);
    assert.strictEqual(payload.enforce_admins, true);
    assert.strictEqual(payload.required_linear_history, true);
  });

  test('stricter current approval count is kept', () => {
    const current = makeCompliantResponse();
    current.required_pull_request_reviews.required_approving_review_count = 3;
    const { payload } = mergePolicy(current, STANDARD_POLICY);
    assert.strictEqual(payload.required_pull_request_reviews.required_approving_review_count, 3);

    const stricterPolicy = structuredClone(STANDARD_POLICY);
    stricterPolicy.required_pull_request_reviews.required_approving_review_count = 5;
    assert.strictEqual(
      mergePolicy(current, stricterPolicy).payload.required_pull_request_reviews.required_approving_review_count,
      5,
      'a policy above the current count still raises it',
    );
  });

  test('enabled booleans stay enabled, as flat booleans', () => {
    const current = makeCompliantResponse();
    current.required_pull_request_reviews.dismiss_stale_reviews = true;
    current.required_pull_request_reviews.require_code_owner_reviews = true;
    current.required_pull_request_reviews.require_last_push_approval = true;
    current.enforce_admins = { enabled: true };
    current.required_linear_history = { enabled: true };
    current.required_conversation_resolution = { enabled: true };
    current.lock_branch = { enabled: true };
    current.block_creations = { enabled: true };
    current.allow_fork_syncing = { enabled: false };
    const { payload } = mergePolicy(current, STANDARD_POLICY);

    assert.strictEqual(payload.required_pull_request_reviews.dismiss_stale_reviews, true);
    assert.strictEqual(payload.required_pull_request_reviews.require_code_owner_reviews, true);
    assert.strictEqual(payload.required_pull_request_reviews.require_last_push_approval, true);
    assert.strictEqual(payload.enforce_admins, true);
    assert.strictEqual(payload.required_linear_history, true);
    assert.strictEqual(payload.required_conversation_resolution, true);
    assert.strictEqual(payload.lock_branch, true);
    assert.strictEqual(payload.block_creations, true);
    assert.strictEqual(payload.allow_fork_syncing, false);
  });

  test('permissive allow_* flags are never turned on', () => {
    const current = makeCompliantResponse();
    current.allow_force_pushes = { enabled: true };
    current.allow_deletions = { enabled: true };
    const { payload } = mergePolicy(current, STANDARD_POLICY);
    assert.strictEqual(payload.allow_force_pushes, false);
    assert.strictEqual(payload.allow_deletions, false);

    // Even a policy that allows them does not loosen a repo that blocks them.
    const loosePolicy = { ...STANDARD_POLICY, allow_force_pushes: true, allow_deletions: true };
    const blocked = mergePolicy(makeCompliantResponse(), loosePolicy).payload;
    assert.strictEqual(blocked.allow_force_pushes, false);
    assert.strictEqual(blocked.allow_deletions, false);
  });

  test('fields the policy does not name are carried over in PUT shape', () => {
    const current = makeCompliantResponse();
    const actors = {
      url: 'https://api.github.com/x',
      users: [{ login: 'octocat', id: 1 }],
      teams: [{ slug: 'core', id: 2 }],
      apps: [{ slug: 'release-bot', id: 3 }],
    };
    current.required_pull_request_reviews.dismissal_restrictions = actors;
    current.required_pull_request_reviews.bypass_pull_request_allowances = actors;
    current.restrictions = actors;
    const { payload } = mergePolicy(current, STANDARD_POLICY);

    const expected = { users: ['octocat'], teams: ['core'], apps: ['release-bot'] };
    assert.deepStrictEqual(payload.required_pull_request_reviews.dismissal_restrictions, expected);
    assert.deepStrictEqual(payload.required_pull_request_reviews.bypass_pull_request_allowances, expected);
    assert.deepStrictEqual(payload.restrictions, expected);
  });

  test('checks with app_id are preserved over the legacy contexts list', () => {
    const current = makeCompliantResponse();
    current.required_status_checks = {
      strict: true,
      contexts: ['ci/build', 'ci/test'],
      checks: [{ context: 'ci/build', app_id: 15368 }, { context: 'ci/test', app_id: null }],
    };
    const { payload } = mergePolicy(current, STANDARD_POLICY);
    assert.deepStrictEqual(payload.required_status_checks, {
      strict: true,
      checks: [{ context: 'ci/build', app_id: 15368 }, { context: 'ci/test', app_id: -1 }],
    });
  });

  test('an empty push-restriction list (nobody may push) is kept, not dropped', () => {
    const current = makeCompliantResponse();
    current.restrictions = { users: [], teams: [], apps: [] };
    const { payload } = mergePolicy(current, STANDARD_POLICY);
    assert.deepStrictEqual(payload.restrictions, { users: [], teams: [], apps: [] });
  });

  test('null current yields exactly the policy payload', () => {
    assert.deepStrictEqual(mergePolicy(null, STANDARD_POLICY).payload, {
      required_pull_request_reviews: {
        required_approving_review_count: 0,
        dismiss_stale_reviews: false,
        require_code_owner_reviews: false,
      },
      required_status_checks: { strict: true, contexts: [] },
      enforce_admins: false,
      restrictions: null,
      allow_force_pushes: false,
      allow_deletions: false,
      required_linear_history: false,
    });
  });

  test('a compliant repo with no extras is sent back unchanged', () => {
    const { payload } = mergePolicy(makeCompliantResponse(), STANDARD_POLICY);
    assert.deepStrictEqual(Object.keys(payload).sort(), Object.keys(STANDARD_POLICY).sort());
    assert.deepStrictEqual(Object.keys(payload.required_pull_request_reviews), [
      'required_approving_review_count', 'dismiss_stale_reviews', 'require_code_owner_reviews',
    ]);
  });
});

// ─── normalizeRestrictions (via buildGapTable) ────────────────────────────────

describe('normalizeRestrictions via buildGapTable', () => {
  test('non-empty users restrictions returns the restrictions object', () => {
    const response = makeCompliantResponse();
    response.restrictions = { users: [{ login: 'admin' }], teams: [], apps: [] };
    const result = buildGapTable(response, STANDARD_POLICY);
    const restrictionsGap = result.gaps.find(g => g.setting === 'restrictions');
    assert.ok(restrictionsGap, 'should have restrictions gap entry');
    assert.strictEqual(restrictionsGap.pass, true, 'push restrictions are stricter than policy null');
    assert.notStrictEqual(restrictionsGap.actual, null, 'actual should be the populated restrictions object, not null');
    assert.deepStrictEqual(
      restrictionsGap.actual,
      { users: [{ login: 'admin' }], teams: [], apps: [] },
      'actual should be the original restrictions object',
    );
  });

  test('non-empty teams restrictions returns the restrictions object', () => {
    const response = makeCompliantResponse();
    response.restrictions = { users: [], teams: [{ slug: 'admins' }], apps: [] };
    const result = buildGapTable(response, STANDARD_POLICY);
    const restrictionsGap = result.gaps.find(g => g.setting === 'restrictions');
    assert.strictEqual(restrictionsGap.pass, true, 'push restrictions are stricter than policy null');
    assert.notStrictEqual(restrictionsGap.actual, null);
  });

  test('non-empty apps restrictions returns the restrictions object', () => {
    const response = makeCompliantResponse();
    response.restrictions = { users: [], teams: [], apps: [{ slug: 'github-actions' }] };
    const result = buildGapTable(response, STANDARD_POLICY);
    const restrictionsGap = result.gaps.find(g => g.setting === 'restrictions');
    assert.strictEqual(restrictionsGap.pass, true, 'push restrictions are stricter than policy null');
    assert.notStrictEqual(restrictionsGap.actual, null);
  });

  test('non-object restrictions passes through unchanged', () => {
    // GitHub responses shouldn't put strings here, but normalize must not crash.
    const response = makeCompliantResponse();
    response.restrictions = 'unexpected-string';
    const result = buildGapTable(response, STANDARD_POLICY);
    const restrictionsGap = result.gaps.find(g => g.setting === 'restrictions');
    assert.strictEqual(
      restrictionsGap.actual,
      'unexpected-string',
      'non-object value passed through normalizeRestrictions unchanged',
    );
  });

  test('null restrictions normalized to null (matches policy)', () => {
    const response = makeCompliantResponse();
    response.restrictions = null;
    const result = buildGapTable(response, STANDARD_POLICY);
    const restrictionsGap = result.gaps.find(g => g.setting === 'restrictions');
    assert.strictEqual(restrictionsGap.pass, true, 'null restrictions matches policy null');
    assert.strictEqual(restrictionsGap.actual, null);
  });

  test('empty users/teams/apps normalized to null (matches policy)', () => {
    const response = makeCompliantResponse();
    response.restrictions = { users: [], teams: [], apps: [] };
    const result = buildGapTable(response, STANDARD_POLICY);
    const restrictionsGap = result.gaps.find(g => g.setting === 'restrictions');
    assert.strictEqual(restrictionsGap.pass, true, 'all-empty arrays normalized to null, matches policy');
    assert.strictEqual(restrictionsGap.actual, null);
  });
});

// ─── applyFix (dry-run path) ──────────────────────────────────────────────────

describe('applyFix', () => {
  test('dry-run returns payload without applying', () => {
    const payload = {
      required_pull_request_reviews: { required_approving_review_count: 0 },
      required_status_checks: { strict: true, contexts: ['ci'] },
      enforce_admins: false,
      restrictions: null,
      allow_force_pushes: false,
      allow_deletions: false,
      required_linear_history: false,
    };
    const result = applyFix('owner', 'repo', 'main', payload, true);
    assert.strictEqual(result.applied, false, 'dry-run should not apply');
    assert.deepStrictEqual(result.payload, payload, 'should return the payload unchanged');
    assert.strictEqual(
      Object.prototype.hasOwnProperty.call(result, 'success'),
      false,
      'success field absent when not applied',
    );
    assert.strictEqual(
      Object.prototype.hasOwnProperty.call(result, 'error'),
      false,
      'error field absent when not applied',
    );
  });

  test('dry-run preserves payload object identity', () => {
    const payload = { test: 'value' };
    const result = applyFix('owner', 'repo', 'main', payload, true);
    assert.strictEqual(result.payload, payload, 'should return same payload reference, not a copy');
  });

  test('dry-run shape is consistent across payload variants', () => {
    const empty = applyFix('o', 'r', 'main', {}, true);
    assert.strictEqual(empty.applied, false);
    assert.deepStrictEqual(empty.payload, {});

    const withContexts = applyFix('o', 'r', 'release', { required_status_checks: { contexts: ['a', 'b'] } }, true);
    assert.strictEqual(withContexts.applied, false);
    assert.deepStrictEqual(withContexts.payload.required_status_checks.contexts, ['a', 'b']);
  });
});

// ─── formatGapTable ───────────────────────────────────────────────────────────

describe('formatGapTable', () => {
  test('renders header with owner/repo/branch', () => {
    const gapResult = buildGapTable(makeCompliantResponse(), STANDARD_POLICY);
    const text = formatGapTable('myorg', 'myrepo', 'main', gapResult);
    assert.ok(text.includes('myorg/myrepo'), 'header should include owner/repo');
    assert.ok(text.includes('main'), 'header should include branch');
    assert.ok(text.includes('Branch Protection Audit'), 'should have title');
  });

  test('renders header columns', () => {
    const gapResult = buildGapTable(makeCompliantResponse(), STANDARD_POLICY);
    const text = formatGapTable('o', 'r', 'main', gapResult);
    assert.ok(text.includes('Setting'), 'should have Setting header');
    assert.ok(text.includes('Expected'), 'should have Expected header');
    assert.ok(text.includes('Actual'), 'should have Actual header');
    assert.ok(text.includes('Result'), 'should have Result header');
  });

  test('renders every gap row with PASS for compliant input', () => {
    const gapResult = buildGapTable(makeCompliantResponse(), STANDARD_POLICY);
    const text = formatGapTable('o', 'r', 'main', gapResult);
    for (const gap of gapResult.gaps) {
      assert.ok(text.includes(gap.setting), `output should include setting: ${gap.setting}`);
    }
    assert.ok(text.includes('PASS'), 'compliant table should contain PASS labels');
  });

  test('renders FAIL labels for non-compliant input', () => {
    const gapResult = buildGapTable(makeNonCompliantResponse(), STANDARD_POLICY);
    const text = formatGapTable('o', 'r', 'main', gapResult);
    assert.ok(text.includes('FAIL'), 'non-compliant table should contain FAIL labels');
  });

  test('summary line shows passCount/totalCount', () => {
    const gapResult = buildGapTable(makeCompliantResponse(), STANDARD_POLICY);
    const text = formatGapTable('o', 'r', 'main', gapResult);
    assert.ok(
      text.includes(`${gapResult.passCount}/${gapResult.totalCount} settings compliant`),
      'should include summary line in "N/M settings compliant" form',
    );
  });

  test('returns a string with newline-separated rows', () => {
    const gapResult = buildGapTable(makeCompliantResponse(), STANDARD_POLICY);
    const text = formatGapTable('o', 'r', 'main', gapResult);
    assert.strictEqual(typeof text, 'string', 'returns a string');
    const lines = text.split('\n');
    // header + blank + columns + separator + N gaps + blank + summary
    assert.ok(
      lines.length >= gapResult.gaps.length + 5,
      `expected at least gaps+5 lines, got ${lines.length}`,
    );
  });

  test('handles null protection (no current protection) without crashing', () => {
    const gapResult = buildGapTable(null, STANDARD_POLICY);
    const text = formatGapTable('o', 'r', 'main', gapResult);
    assert.ok(text.includes('Branch Protection Audit'));
    assert.ok(text.includes('FAIL'), 'unprotected branch should produce FAIL rows');
  });
});

// ─── Dispatch integration ─────────────────────────────────────────────────────

describe('harden-repo dispatch', () => {
  test('harden-repo without gh available exits with clear error', () => {
    // Run with a fake HOME to ensure gh auth fails
    const result = runGsdTools(
      ['harden-repo'],
      process.cwd(),
      { HOME: '/tmp/fake-home-harden-repo-test', GH_CONFIG_DIR: '/tmp/fake-gh-config' },
    );
    assert.strictEqual(result.success, false, 'should fail when gh is not authenticated');
    assert.ok(
      result.error.includes('gh') || result.error.includes('Error'),
      `error should mention gh or be a clear error message, got: ${result.error}`,
    );
  });
});

// ─── Fake gh CLI (no network, no real branch protection mutation) ─────────────

describe('harden-repo with stubbed gh', () => {
  let dir;
  let env;

  // Fake `gh` driven by files in FAKE_GH_DIR: view.json, get.json, get_after.json,
  // get_err, auth_fail, view_fail, put_fail. PUT bodies are captured to put.json.
  const FAKE_GH = `#!/bin/sh
D="$FAKE_GH_DIR"
case "$1 $2" in
  "auth status") [ -f "$D/auth_fail" ] && { echo "not logged in" >&2; exit 1; }; exit 0 ;;
  "repo view") [ -f "$D/view_fail" ] && { echo "no remote" >&2; exit 1; }; cat "$D/view.json"; exit 0 ;;
  "api -X") cat > "$D/put.json"; [ -f "$D/put_fail" ] && { echo "HTTP 403 forbidden" >&2; exit 1; }; exit 0 ;;
  "api repos/"*)
    if [ -f "$D/put.json" ] && [ -f "$D/get_after.json" ]; then cat "$D/get_after.json"; exit 0; fi
    [ -f "$D/get_err" ] && { cat "$D/get_err" >&2; exit 1; }
    cat "$D/get.json"; exit 0 ;;
esac
exit 2
`;

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-fake-gh-'));
    fs.mkdirSync(path.join(dir, 'bin'));
    fs.writeFileSync(path.join(dir, 'bin', 'gh'), FAKE_GH, { mode: 0o755 });
    env = { PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}`, FAKE_GH_DIR: dir };
  });

  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  function reset(files = {}) {
    for (const f of fs.readdirSync(dir)) if (f !== 'bin') fs.rmSync(path.join(dir, f));
    const base = { 'view.json': { owner: { login: 'acme' }, name: 'widgets' } };
    for (const [f, c] of Object.entries({ ...base, ...files })) {
      fs.writeFileSync(path.join(dir, f), typeof c === 'string' ? c : JSON.stringify(c));
    }
  }

  function run(args) {
    return runGsdTools(['harden-repo', ...args], process.cwd(), env);
  }

  test('audit of compliant repo reports allPass and never PUTs', () => {
    reset({ 'get.json': makeCompliantResponse() });
    const r = run([]);
    assert.strictEqual(r.success, true, r.error);
    const out = JSON.parse(r.output);
    assert.strictEqual(out.owner, 'acme');
    assert.strictEqual(out.repo, 'widgets');
    assert.strictEqual(out.allPass, true);
    assert.strictEqual(out.noProtection, false);
    assert.strictEqual(fs.existsSync(path.join(dir, 'put.json')), false);
  });

  test('"Branch not protected" 404 is treated as no protection', () => {
    reset({ get_err: 'gh: Branch not protected (HTTP 404)' });
    const out = JSON.parse(run([]).output);
    assert.strictEqual(out.noProtection, true);
    assert.strictEqual(out.allPass, false);
  });

  test('plain 404 Not Found (no admin access) exits with error, not "no protection"', () => {
    reset({ get_err: 'gh: Not Found (HTTP 404)' });
    const r = run(['--fix']);
    assert.strictEqual(r.success, false);
    assert.ok(r.error.includes('needs admin access'), r.error);
    assert.strictEqual(fs.existsSync(path.join(dir, 'put.json')), false);
  });

  test('non-404 read failure exits with error', () => {
    reset({ get_err: 'HTTP 500 server exploded' });
    const r = run([]);
    assert.strictEqual(r.success, false);
    assert.ok(r.error.includes('Failed to read branch protection'), r.error);
  });

  test('unparseable protection response exits with error', () => {
    reset({ 'get.json': 'not-json{' });
    const r = run([]);
    assert.strictEqual(r.success, false);
    assert.ok(r.error.includes('Failed to parse branch protection response'), r.error);
  });

  test('unauthenticated gh exits with login hint', () => {
    reset({ auth_fail: '' });
    const r = run([]);
    assert.strictEqual(r.success, false);
    assert.ok(r.error.includes('gh auth login'), r.error);
  });

  test('repo detection failure exits with error', () => {
    reset({ view_fail: '' });
    const r = run([]);
    assert.strictEqual(r.success, false);
    assert.ok(r.error.includes('Could not detect repo'), r.error);
  });

  test('unparseable repo view output exits with error', () => {
    reset({ 'view.json': 'garbage' });
    const r = run([]);
    assert.strictEqual(r.success, false);
    assert.ok(r.error.includes('Failed to parse gh repo view output'), r.error);
  });

  test('repo view missing name exits with error', () => {
    reset({ 'view.json': { owner: { login: 'acme' } } });
    const r = run([]);
    assert.strictEqual(r.success, false);
    assert.ok(r.error.includes('Could not determine owner/repo'), r.error);
  });

  test('string owner (no login object) is accepted', () => {
    reset({ 'view.json': { owner: 'solo', name: 'tool' }, 'get.json': makeCompliantResponse() });
    const out = JSON.parse(run([]).output);
    assert.strictEqual(out.owner, 'solo');
  });

  test('unsafe branch name is rejected before any PUT', () => {
    reset({ 'get.json': makeCompliantResponse() });
    const r = run(['--fix', '--branch', 'main;rm -rf x']);
    assert.strictEqual(r.success, false);
    assert.strictEqual(fs.existsSync(path.join(dir, 'put.json')), false);
  });

  test('--fix --dry-run returns merged payload without PUT', () => {
    reset({ 'get.json': makeNonCompliantResponse() });
    const out = JSON.parse(run(['--fix', '--dry-run']).output);
    assert.strictEqual(out.applied, false);
    assert.strictEqual(out.dryRun, true);
    assert.deepStrictEqual(out.payload.required_status_checks.contexts, ['ci/build']);
    assert.strictEqual(fs.existsSync(path.join(dir, 'put.json')), false);
  });

  test('--fix PUTs full payload and verifies post-fix state', () => {
    reset({ 'get.json': makeNonCompliantResponse(), 'get_after.json': makeCompliantResponse() });
    const out = JSON.parse(run(['--fix']).output);
    assert.strictEqual(out.applied, true);
    assert.strictEqual(out.fixSuccess, true);
    assert.strictEqual(out.fixError, null);
    assert.strictEqual(out.verified, true);
    assert.strictEqual(out.verifiedPassCount, out.verifiedGaps.length);
    const put = JSON.parse(fs.readFileSync(path.join(dir, 'put.json'), 'utf-8'));
    assert.strictEqual(put.required_pull_request_reviews.required_approving_review_count, 2, 'stricter count kept');
    assert.strictEqual(put.enforce_admins, true, 'enabled protection kept');
    assert.strictEqual(put.allow_force_pushes, false, 'weaker setting tightened');
    assert.deepStrictEqual(put.required_status_checks.contexts, ['ci/build']);
  });

  test('--fix reports PUT failure and skips verification', () => {
    reset({ 'get.json': makeNonCompliantResponse(), put_fail: '' });
    const out = JSON.parse(run(['--fix']).output);
    assert.strictEqual(out.applied, true);
    assert.strictEqual(out.fixSuccess, false);
    assert.ok(out.fixError.includes('403'), out.fixError);
    assert.strictEqual('verified' in out, false);
  });

  test('--fix on unprotected branch warns about missing contexts', () => {
    reset({ get_err: 'HTTP 404 Branch not protected' });
    const out = JSON.parse(run(['--fix', '--dry-run']).output);
    assert.strictEqual(out.noProtection, true);
    assert.strictEqual(out.mergeWarnings.length, 1);
    assert.deepStrictEqual(out.payload.required_status_checks.contexts, []);
  });

  test('--raw prints the human gap table', () => {
    reset({ 'get.json': makeCompliantResponse() });
    const r = runGsdTools(['harden-repo', '--raw'], process.cwd(), env);
    assert.ok(r.output.includes('Branch Protection Audit: acme/widgets (main)'), r.output);
  });

  test('applyFix real path PUTs payload and surfaces success/failure', () => {
    reset();
    const savedPath = process.env.PATH;
    Object.assign(process.env, env);
    try {
      const ok = applyFix('acme', 'widgets', 'main', { a: 1 }, false);
      assert.deepStrictEqual(ok, { applied: true, payload: { a: 1 }, success: true });
      assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(dir, 'put.json'), 'utf-8')), { a: 1 });
      fs.writeFileSync(path.join(dir, 'put_fail'), '');
      const bad = applyFix('acme', 'widgets', 'main', { a: 1 }, false);
      assert.strictEqual(bad.success, false);
      assert.ok(bad.error.includes('403'));
    } finally {
      process.env.PATH = savedPath;
      delete process.env.FAKE_GH_DIR;
    }
  });

  test('buildGapTable accepts bare-boolean enforce_admins', () => {
    const flat = makeCompliantResponse();
    flat.enforce_admins = false;
    assert.strictEqual(buildGapTable(flat, STANDARD_POLICY).allPass, true);
  });

  test('mergePolicy tolerates checks entries without app_id or as bare strings', () => {
    const cur = makeCompliantResponse();
    cur.required_status_checks = { strict: true, contexts: [], checks: [{ context: 'a' }, 'b'] };
    assert.deepStrictEqual(
      mergePolicy(cur, STANDARD_POLICY).payload.required_status_checks.checks,
      [{ context: 'a', app_id: -1 }, { context: 'b', app_id: -1 }],
    );
  });
});
