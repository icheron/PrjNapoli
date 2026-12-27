import { describe, it, expect, beforeEach } from 'vitest';
import { memoryStore } from '../src/db/datastore.js';
import { ScoringService } from '../src/services/scoring.service.js';
import { PolicyService } from '../src/services/policy.service.js';
import { GroupService } from '../src/services/group.service.js';
import { AuditService } from '../src/services/audit.service.js';
import { UserService } from '../src/services/user.service.js';
import { UserRole, UserStatus, PolicyScope, AssessmentClientStatus, ScoringWorkflowStatus } from '../src/common/types.js';

describe('Scoring Engine, RBAC & Policy Precedence Unit Tests', () => {
  beforeEach(() => {
    memoryStore.clear();
  });

  it('calculates deterministic psychological scores, reverse-scoring, and norm distributions', () => {
    const scales = [
      {
        id: 'SOMATIC_ANXIETY',
        name: { en: 'Somatic Anxiety' },
        item_ids: ['Q1', 'Q2', 'Q3'],
        reverse_scored_items: ['Q3'],
        item_max_value: 4,
        weights: { Q1: 2.0 }, // Weighted item
        norm_tables: [
          {
            mean: 6.0,
            standard_deviation: 2.0,
            bands: [
              { min_t: 0, max_t: 55, label: { en: 'Normal' }, severity: 'NORMAL' },
              { min_t: 56, max_t: 65, label: { en: 'Moderate' }, severity: 'MODERATE' },
              { min_t: 66, max_t: 100, label: { en: 'Severe' }, severity: 'SEVERE' }
            ]
          }
        ]
      }
    ];

    // Answers: Q1 = 3 (weight 2.0 -> 6), Q2 = 2 (weight 1.0 -> 2), Q3 = 1 (reverse: 4 - 1 = 3)
    // Raw sum: 6 + 2 + 3 = 11
    const answers = { Q1: 3, Q2: 2, Q3: 1 };
    const schema = { sections: [] };

    const results = ScoringService.calculateScales(scales, answers, schema);
    const somatic = results['SOMATIC_ANXIETY'];

    expect(somatic).toBeDefined();
    expect(somatic.rawScore).toBe(11);
    // Z-Score = (11 - 6) / 2 = 2.5
    expect(somatic.zScore).toBe(2.5);
    // T-Score = 50 + 10 * 2.5 = 75
    expect(somatic.tScore).toBe(75);
    // Percentile rank for Z=2.5 should be ~99.4%
    expect(somatic.percentile).toBeGreaterThan(99);
    // Clinical severity
    expect(somatic.interpretation?.severity).toBe('SEVERE');
  });

  it('strictly enforces the 5-tier result permission precedence hierarchy', () => {
    const assignmentId = 'assign-001';
    const clientId = 'client-001';
    const groupId = 'group-001';
    const testVersionId = 'test-v1-001';

    // Mock test version with default policy: can_view_results = false
    memoryStore.testVersions.set(testVersionId, {
      id: testVersionId,
      schemaJson: {
        test: {
          default_result_policy: {
            can_view_results: false,
            can_download_pdf: false,
            requires_professional_approval: true
          }
        }
      }
    });

    // 1. Initial resolution: falls back to Tier 4 (Test default: false)
    let perm = PolicyService.resolveEffectivePermission({ assignmentId, clientId, testVersionId, groupId });
    expect(perm.canViewResults).toBe(false);
    expect(perm.resolvedAtScope).toBe(PolicyScope.TEST);

    // 2. Add Group policy: can_view_results = true (Tier 3)
    memoryStore.resultAccessPolicies.set('group-policy', {
      id: 'gp-1',
      scopeType: PolicyScope.GROUP,
      groupId: groupId,
      canViewResults: true,
      canDownloadPdf: false,
      requiresProfessionalApproval: true,
      accessWindowDays: 60
    });

    perm = PolicyService.resolveEffectivePermission({ assignmentId, clientId, testVersionId, groupId });
    expect(perm.canViewResults).toBe(true);
    expect(perm.resolvedAtScope).toBe(PolicyScope.GROUP);

    // 3. Add Client individual override: can_view_results = false (Tier 2 overrides Group!)
    memoryStore.resultAccessPolicies.set('client-override', {
      id: 'cp-1',
      scopeType: PolicyScope.CLIENT,
      targetId: clientId,
      canViewResults: false,
      canDownloadPdf: false,
      requiresProfessionalApproval: true,
      accessWindowDays: 30
    });

    perm = PolicyService.resolveEffectivePermission({ assignmentId, clientId, testVersionId, groupId });
    expect(perm.canViewResults).toBe(false);
    expect(perm.resolvedAtScope).toBe(PolicyScope.CLIENT);

    // 4. Add Assignment-level authorization: can_view_results = true, can_download_pdf = true (Tier 1 overrides all!)
    memoryStore.resultAccessPolicies.set('assign-policy', {
      id: 'ap-1',
      scopeType: PolicyScope.ASSIGNMENT,
      assignmentId: assignmentId,
      canViewResults: true,
      canDownloadPdf: true,
      requiresProfessionalApproval: false,
      accessWindowDays: 90
    });

    perm = PolicyService.resolveEffectivePermission({ assignmentId, clientId, testVersionId, groupId });
    expect(perm.canViewResults).toBe(true);
    expect(perm.canDownloadPdf).toBe(true);
    expect(perm.resolvedAtScope).toBe(PolicyScope.ASSIGNMENT);
  });

  it('enforces group deactivation cascade and individual restoration policy', async () => {
    const admin = { id: 'admin-1', role: UserRole.ADMIN };

    // Create group
    const group = await GroupService.createGroup(admin, { code: 'CLINIC-A', name: 'Clinic Alpha' });

    // Create two clients: client 1 (Active) and client 2 (Individually Inactive)
    const client1 = await UserService.createUser(admin, {
      username: 'active_client',
      role: UserRole.CLIENT,
      firstName: 'Jane',
      lastName: 'Doe',
      password: 'SecurePass123!'
    });

    const client2 = await UserService.createUser(admin, {
      username: 'inactive_client',
      role: UserRole.CLIENT,
      firstName: 'John',
      lastName: 'Smith',
      password: 'SecurePass123!'
    });
    // Manually set client2 to INACTIVE
    client2.status = UserStatus.INACTIVE;

    await GroupService.addMember(admin, group.id, client1.id);
    await GroupService.addMember(admin, group.id, client2.id);

    // Deactivate Group -> Client 1 should become SUSPENDED
    await GroupService.setGroupStatus(admin, group.id, false);
    expect(memoryStore.users.get(client1.id)?.status).toBe(UserStatus.SUSPENDED);
    expect(memoryStore.users.get(client2.id)?.status).toBe(UserStatus.INACTIVE);

    // Reactivate Group -> Client 1 should be restored to ACTIVE; Client 2 MUST REMAIN INACTIVE!
    await GroupService.setGroupStatus(admin, group.id, true);
    expect(memoryStore.users.get(client1.id)?.status).toBe(UserStatus.ACTIVE);
    expect(memoryStore.users.get(client2.id)?.status).toBe(UserStatus.INACTIVE);
  });

  it('guarantees cryptographic tamper-evidence in audit hash chain', async () => {
    await AuditService.log({
      userId: 'user-1',
      role: 'ADMIN',
      action: 'ACTION_ONE',
      targetType: 'Item',
      targetId: '1'
    });

    await AuditService.log({
      userId: 'user-2',
      role: 'CLIENT',
      action: 'ACTION_TWO',
      targetType: 'Item',
      targetId: '2'
    });

    await AuditService.log({
      userId: 'user-3',
      role: 'SCORER',
      action: 'ACTION_THREE',
      targetType: 'Item',
      targetId: '3'
    });

    // Initial chain verification passes
    const initialCheck = AuditService.verifyIntegrity();
    expect(initialCheck.isValid).toBe(true);

    // Tamper with record #2 in memory
    memoryStore.auditEvents[1].action = 'TAMPERED_ACTION_MALICIOUS';

    // Verification must now fail and pinpoint sequence #2!
    const tamperedCheck = AuditService.verifyIntegrity();
    expect(tamperedCheck.isValid).toBe(false);
    expect(tamperedCheck.brokenAtSequence).toBe(2);
  });
});
