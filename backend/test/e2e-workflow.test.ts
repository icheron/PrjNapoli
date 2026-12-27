import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { memoryStore } from '../src/db/datastore.js';
import { UserService } from '../src/services/user.service.js';
import { UserRole, UserStatus } from '../src/common/types.js';

describe('NAPOLI-01A End-to-End Enterprise Lifecycle Workflow', () => {
  const app = createApp();

  beforeEach(() => {
    memoryStore.clear();
  });

  it('executes full end-to-end workflow across all three roles and portals', async () => {
    // -------------------------------------------------------------
    // Step 1: Super Administrator Bootstrap Activation
    // -------------------------------------------------------------
    const invites = await UserService.bootstrapSuperAdmins();
    const superAdminInvite = invites.find(i => i.email.toLowerCase() === 'constanciai@gmail.com');
    expect(superAdminInvite).toBeDefined();

    const activateRes = await request(app)
      .post('/api/v1/auth/activate')
      .send({
        token: superAdminInvite!.activationToken,
        newPassword: 'SuperMasterPassword2026!',
        firstName: 'Ijolene',
        lastName: 'Constancia'
      });

    expect(activateRes.status).toBe(200);
    expect(activateRes.body.data.user.status).toBe(UserStatus.ACTIVE);

    // Login as SuperAdmin
    const superAdminLoginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        credential: 'constanciai@gmail.com',
        password: 'SuperMasterPassword2026!'
      });

    expect(superAdminLoginRes.status).toBe(200);
    const superAdminCookie = superAdminLoginRes.headers['set-cookie'][0];
    expect(superAdminCookie).toBeDefined();

    // -------------------------------------------------------------
    // Step 2: SuperAdmin creates Admin, Scorer, and Client
    // -------------------------------------------------------------
    // Create Admin
    const createAdminRes = await request(app)
      .post('/api/v1/admin/users')
      .set('Cookie', superAdminCookie)
      .send({
        username: 'staff_admin',
        email: 'staff.admin@rvrconsult.com',
        password: 'AdminPassword2026!',
        role: UserRole.ADMIN,
        firstName: 'Marcus',
        lastName: 'Director'
      });
    expect(createAdminRes.status).toBe(201);
    const adminUser = createAdminRes.body.data.user;

    // Create Scoring Professional
    const createScorerRes = await request(app)
      .post('/api/v1/admin/users')
      .set('Cookie', superAdminCookie)
      .send({
        username: 'licensed_scorer',
        email: 'scorer.evaluator@rvrconsult.com',
        password: 'ScorerPassword2026!',
        role: UserRole.SCORING_PROFESSIONAL,
        firstName: 'Dr. Elena',
        lastName: 'Psych'
      });
    expect(createScorerRes.status).toBe(201);

    // Create Client
    const createClientRes = await request(app)
      .post('/api/v1/admin/users')
      .set('Cookie', superAdminCookie)
      .send({
        username: 'client_patient_01',
        password: 'PatientSecret2026!',
        role: UserRole.CLIENT,
        firstName: 'Carlos',
        lastName: 'Santana',
        preferredLanguage: 'es'
      });
    expect(createClientRes.status).toBe(201);
    const clientUser = createClientRes.body.data.user;

    // -------------------------------------------------------------
    // Step 3: Admin logs in, creates Group, and adds Client
    // -------------------------------------------------------------
    const adminLoginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        credential: 'staff.admin@rvrconsult.com',
        password: 'AdminPassword2026!'
      });
    const adminCookie = adminLoginRes.headers['set-cookie'][0];

    const createGroupRes = await request(app)
      .post('/api/v1/admin/groups')
      .set('Cookie', adminCookie)
      .send({
        code: 'GRP-HEALTH-01',
        name: 'Regional Mental Health Center',
        description: 'Primary clinical outpatient group'
      });
    expect(createGroupRes.status).toBe(201);
    const group = createGroupRes.body.data.group;

    const addMemberRes = await request(app)
      .post(`/api/v1/admin/groups/${group.id}/members`)
      .set('Cookie', adminCookie)
      .send({ userId: clientUser.id });
    expect(addMemberRes.status).toBe(200);

    // -------------------------------------------------------------
    // Step 4: SuperAdmin imports and publishes dynamic JSON test
    // -------------------------------------------------------------
    const syntheticTestJson = {
      schema_version: '1.0',
      test: {
        code: 'CLINICAL-DEPRESSION-INDEX',
        version: '1.0.0',
        name: { en: 'Clinical Depression Index', es: 'Índice de Depresión Clínica' },
        category: 'Clinical',
        estimated_minutes: 10,
        languages: ['en', 'es'],
        instructions: { en: 'Answer all questions based on the last 2 weeks.' },
        default_result_policy: {
          can_view_results: true,
          can_download_pdf: true,
          requires_professional_approval: true
        }
      },
      sections: [
        {
          id: 'sec_mood',
          title: { en: 'Mood Section' },
          questions: [
            {
              id: 'CDI_Q1',
              type: 'single_choice',
              required: true,
              scale_dimension: 'DEPRESSION_SCALE',
              text: { en: 'Persistent Sadness', es: 'Tristeza Persistente' },
              options: [
                { value: 0, numeric_weight: 0, label: { en: 'None' } },
                { value: 1, numeric_weight: 1, label: { en: 'Mild' } },
                { value: 2, numeric_weight: 2, label: { en: 'Moderate' } },
                { value: 3, numeric_weight: 3, label: { en: 'Severe' } }
              ]
            },
            {
              id: 'CDI_Q2',
              type: 'yes_no',
              required: true,
              scale_dimension: 'DEPRESSION_SCALE',
              text: { en: 'Sleep Disturbance', es: 'Alteración del Sueño' },
              options: [
                { value: 'no', numeric_weight: 0, label: { en: 'No' } },
                { value: 'yes', numeric_weight: 2, label: { en: 'Yes' } }
              ]
            }
          ]
        }
      ]
    };

    const importRes = await request(app)
      .post('/api/v1/tests/import')
      .set('Cookie', superAdminCookie)
      .send(syntheticTestJson);
    expect(importRes.status).toBe(201);
    const versionId = importRes.body.data.versionId;

    const publishRes = await request(app)
      .post(`/api/v1/tests/${versionId}/publish`)
      .set('Cookie', superAdminCookie);
    expect(publishRes.status).toBe(200);
    expect(publishRes.body.data.version.isImmutable).toBe(true);

    // -------------------------------------------------------------
    // Step 5: Admin assigns test to Client
    // -------------------------------------------------------------
    const assignRes = await request(app)
      .post('/api/v1/assignments')
      .set('Cookie', adminCookie)
      .send({
        clientId: clientUser.id,
        testVersionId: versionId,
        priority: 'HIGH'
      });
    expect(assignRes.status).toBe(201);
    const assignment = assignRes.body.data.assignment;

    // -------------------------------------------------------------
    // Step 6: Client logs in, loads assessment, autosaves, and submits
    // -------------------------------------------------------------
    const clientLoginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        credential: 'client_patient_01',
        password: 'PatientSecret2026!'
      });
    expect(clientLoginRes.status).toBe(200);
    const clientCookie = clientLoginRes.headers['set-cookie'][0];

    // Client fetches active assessments
    const clientAssessmentsRes = await request(app)
      .get('/api/v1/client/assessments')
      .set('Cookie', clientCookie);
    expect(clientAssessmentsRes.status).toBe(200);
    expect(clientAssessmentsRes.body.data.assessments.length).toBe(1);
    const attemptId = clientAssessmentsRes.body.data.assessments[0].attemptId;

    // Client loads assessment
    const loadRes = await request(app)
      .get(`/api/v1/client/assessments/${attemptId}`)
      .set('Cookie', clientCookie);
    expect(loadRes.status).toBe(200);
    expect(loadRes.body.data.testSchema.test.code).toBe('CLINICAL-DEPRESSION-INDEX');

    // Client autosaves answers (Q1 = 3, Q2 = 'yes')
    const autosaveRes = await request(app)
      .put(`/api/v1/client/assessments/${attemptId}/answers`)
      .set('Cookie', clientCookie)
      .send({
        answers: { CDI_Q1: 3, CDI_Q2: 'yes' },
        pageState: { currentSectionIndex: 0, currentPageIndex: 1 }
      });
    expect(autosaveRes.status).toBe(200);
    expect(autosaveRes.body.data.savedCount).toBe(2);

    // Client finalizes and submits assessment
    const submitRes = await request(app)
      .post(`/api/v1/client/assessments/${attemptId}/submit`)
      .set('Cookie', clientCookie);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.status).toBe('COMPLETED');
    // Scoring status should now be PENDING_SCORING
    expect(submitRes.body.data.scoringStatus).toBe('PENDING_SCORING');

    // -------------------------------------------------------------
    // Step 7: Scoring Professional logs in, scores, and completes sign-off
    // -------------------------------------------------------------
    const scorerLoginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        credential: 'scorer.evaluator@rvrconsult.com',
        password: 'ScorerPassword2026!'
      });
    const scorerCookie = scorerLoginRes.headers['set-cookie'][0];

    // Scorer views evaluation queue
    const queueRes = await request(app)
      .get('/api/v1/scoring/queue')
      .set('Cookie', scorerCookie);
    expect(queueRes.status).toBe(200);
    expect(queueRes.body.data.queue.length).toBeGreaterThan(0);

    // Scorer starts scoring
    const startScoringRes = await request(app)
      .post(`/api/v1/scoring/${attemptId}/start`)
      .set('Cookie', scorerCookie);
    expect(startScoringRes.status).toBe(200);
    expect(startScoringRes.body.data.scoringStatus).toBe('STARTED');

    // Scorer enters clinical qualitative notes
    const progressRes = await request(app)
      .put(`/api/v1/scoring/${attemptId}/progress`)
      .set('Cookie', scorerCookie)
      .send({
        manualScores: { affective_coherence: 6 },
        clinicalNotes: 'Patient demonstrates significant somatic depressive complaints consistent with severe presentation.'
      });
    expect(progressRes.status).toBe(200);

    // Scorer signs off and completes scoring
    const completeScoringRes = await request(app)
      .post(`/api/v1/scoring/${attemptId}/complete`)
      .set('Cookie', scorerCookie)
      .send({ approvalRequired: false });
    expect(completeScoringRes.status).toBe(200);
    expect(completeScoringRes.body.data.scoringStatus).toBe('DONE');
    expect(completeScoringRes.body.data.reportNumber).toMatch(/^RPT-\d{4}-\d{6}$/);

    // -------------------------------------------------------------
    // Step 8: Client downloads authorized PDF evaluation report
    // -------------------------------------------------------------
    const pdfRes = await request(app)
      .get(`/api/v1/client/assessments/${attemptId}/report.pdf`)
      .set('Cookie', clientCookie);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toBe('application/pdf');
    expect(pdfRes.body.length).toBeGreaterThan(100);

    // -------------------------------------------------------------
    // Step 9: Audit Verification (ISO 27001 / ISO 9001 Compliance)
    // -------------------------------------------------------------
    const auditRes = await request(app)
      .get('/api/v1/audit/verify')
      .set('Cookie', superAdminCookie);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.isValid).toBe(true);
  });
});
