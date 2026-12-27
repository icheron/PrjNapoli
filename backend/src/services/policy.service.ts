import { memoryStore } from '../db/datastore.js';
import { PolicyScope } from '../common/types.js';

export interface EffectiveResultPermission {
  canViewResults: boolean;
  canDownloadPdf: boolean;
  requiresProfessionalApproval: boolean;
  accessWindowDays: number | null;
  resolvedAtScope: PolicyScope;
}

export class PolicyService {
  /**
   * Resolves effective result viewing and download permissions using the 5-tier precedence hierarchy:
   * 1. Assignment-Level Authorization (highest priority)
   * 2. Client-Level Individual Override
   * 3. Group-Level Policy
   * 4. Test-Level Definition Default
   * 5. Global System Security Policy (fallback default: strict deny)
   */
  public static resolveEffectivePermission(params: {
    assignmentId: string;
    clientId: string;
    testVersionId: string;
    groupId?: string | null;
  }): EffectiveResultPermission {
    // Tier 1: Assignment-level policy
    const assignmentPolicy = Array.from(memoryStore.resultAccessPolicies.values()).find(
      p => p.scopeType === PolicyScope.ASSIGNMENT && p.assignmentId === params.assignmentId
    );
    if (assignmentPolicy) {
      return {
        canViewResults: assignmentPolicy.canViewResults,
        canDownloadPdf: assignmentPolicy.canDownloadPdf,
        requiresProfessionalApproval: assignmentPolicy.requiresProfessionalApproval,
        accessWindowDays: assignmentPolicy.accessWindowDays,
        resolvedAtScope: PolicyScope.ASSIGNMENT
      };
    }

    // Tier 2: Individual Client override
    const clientPolicy = Array.from(memoryStore.resultAccessPolicies.values()).find(
      p => p.scopeType === PolicyScope.CLIENT && p.targetId === params.clientId
    );
    if (clientPolicy) {
      return {
        canViewResults: clientPolicy.canViewResults,
        canDownloadPdf: clientPolicy.canDownloadPdf,
        requiresProfessionalApproval: clientPolicy.requiresProfessionalApproval,
        accessWindowDays: clientPolicy.accessWindowDays,
        resolvedAtScope: PolicyScope.CLIENT
      };
    }

    // Tier 3: Group-level policy
    if (params.groupId) {
      const groupPolicy = Array.from(memoryStore.resultAccessPolicies.values()).find(
        p => p.scopeType === PolicyScope.GROUP && (p.groupId === params.groupId || p.targetId === params.groupId)
      );
      if (groupPolicy) {
        return {
          canViewResults: groupPolicy.canViewResults,
          canDownloadPdf: groupPolicy.canDownloadPdf,
          requiresProfessionalApproval: groupPolicy.requiresProfessionalApproval,
          accessWindowDays: groupPolicy.accessWindowDays,
          resolvedAtScope: PolicyScope.GROUP
        };
      }
    }

    // Tier 4: Test definition default policy
    const testVersion = memoryStore.testVersions.get(params.testVersionId);
    if (testVersion?.schemaJson?.test?.default_result_policy) {
      const defPolicy = testVersion.schemaJson.test.default_result_policy;
      return {
        canViewResults: defPolicy.can_view_results ?? false,
        canDownloadPdf: defPolicy.can_download_pdf ?? false,
        requiresProfessionalApproval: defPolicy.requires_professional_approval ?? true,
        accessWindowDays: defPolicy.access_window_days ?? null,
        resolvedAtScope: PolicyScope.TEST
      };
    }

    // Tier 5: Global System Security Policy (Zero Trust: Deny)
    return {
      canViewResults: false,
      canDownloadPdf: false,
      requiresProfessionalApproval: true,
      accessWindowDays: 30,
      resolvedAtScope: PolicyScope.GLOBAL
    };
  }

  /**
   * Evaluates whether an authenticated client can currently view/download results for a specific attempt
   */
  public static canClientAccessResult(clientId: string, attemptId: string, action: 'VIEW' | 'DOWNLOAD'): { allowed: boolean; reason?: string } {
    const attempt = memoryStore.assessmentAttempts.get(attemptId);
    if (!attempt) return { allowed: false, reason: 'Attempt not found' };

    if (attempt.clientId !== clientId) {
      return { allowed: false, reason: 'You do not own this assessment' };
    }

    if (attempt.assessmentStatus !== 'COMPLETED') {
      return { allowed: false, reason: 'Assessment is not completed' };
    }

    const assignment = memoryStore.testAssignments.get(attempt.assignmentId);
    const permission = this.resolveEffectivePermission({
      assignmentId: attempt.assignmentId,
      clientId,
      testVersionId: attempt.testVersionId,
      groupId: assignment?.groupId
    });

    if (permission.requiresProfessionalApproval && attempt.scoringStatus !== 'DONE') {
      return { allowed: false, reason: 'Results are pending licensed professional review and approval' };
    }

    if (action === 'VIEW' && !permission.canViewResults) {
      return { allowed: false, reason: 'Client result viewing is disabled by institutional policy' };
    }

    if (action === 'DOWNLOAD' && !permission.canDownloadPdf) {
      return { allowed: false, reason: 'Client PDF download is prohibited by institutional policy' };
    }

    return { allowed: true };
  }
}
