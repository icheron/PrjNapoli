import { describe, it, expect, beforeEach } from 'vitest';
import { TestEngineService } from '../src/services/test-engine.service.js';
import { memoryStore } from '../src/db/datastore.js';
import { UserRole, TestVersionStatus } from '../src/common/types.js';

describe('Dynamic Test Engine Unit Tests', () => {
  beforeEach(() => {
    memoryStore.clear();
  });

  const validTestDefinition = {
    schema_version: '1.0',
    test: {
      code: 'TEST-NEO-01',
      version: '1.0.0',
      name: { en: 'Personality Inventory', nl: 'Persoonlijkheidsvragenlijst', pap: 'Test di Personalidat', es: 'Inventario de Personalidad' },
      category: 'Personality',
      estimated_minutes: 20,
      languages: ['en', 'nl', 'pap', 'es'],
      instructions: { en: 'Answer honestly.' }
    },
    sections: [
      {
        id: 'sec_extraversion',
        title: { en: 'Extraversion Scale' },
        questions: [
          {
            id: 'Q_SOC_01',
            type: 'single_choice',
            required: true,
            text: { en: 'I enjoy social gatherings.', nl: 'Ik geniet van sociale bijeenkomsten.' },
            options: [
              { value: 1, numeric_weight: 1, label: { en: 'Strongly Disagree' } },
              { value: 2, numeric_weight: 2, label: { en: 'Disagree' } },
              { value: 3, numeric_weight: 3, label: { en: 'Neutral' } },
              { value: 4, numeric_weight: 4, label: { en: 'Agree' } },
              { value: 5, numeric_weight: 5, label: { en: 'Strongly Agree' } }
            ]
          },
          {
            id: 'Q_SOC_DETAIL_01A',
            type: 'free_text',
            required: false,
            visibility_rule: {
              operator: 'GREATER_THAN',
              field: 'Q_SOC_01',
              value: 3
            },
            text: { en: 'Describe your favorite social setting:' }
          }
        ]
      }
    ]
  };

  it('validates a compliant JSON test definition successfully', () => {
    const res = TestEngineService.validateDefinition(validTestDefinition);
    expect(res.valid).toBe(true);
    expect(res.definition).toBeDefined();
  });

  it('detects duplicate question IDs across sections', () => {
    const invalidDef = JSON.parse(JSON.stringify(validTestDefinition));
    invalidDef.sections[0].questions.push({
      id: 'Q_SOC_01', // Duplicate!
      type: 'free_text',
      required: false,
      text: { en: 'Another question' }
    });

    const res = TestEngineService.validateDefinition(invalidDef);
    expect(res.valid).toBe(false);
    expect(res.errors?.some(e => e.includes('Duplicate question ID'))).toBe(true);
  });

  it('imports and publishes a test version making it strictly immutable', async () => {
    const actor = { id: 'admin-uuid', role: UserRole.SUPER_ADMIN };

    // Import draft
    const imported = await TestEngineService.importTestDefinition(actor, validTestDefinition);
    expect(imported.testId).toBeDefined();
    expect(imported.version).toBe('1.0.0');

    const versionRecord = memoryStore.testVersions.get(imported.versionId);
    expect(versionRecord?.isImmutable).toBe(false);
    expect(versionRecord?.status).toBe(TestVersionStatus.VALIDATED);

    // Publish test version
    const published = await TestEngineService.publishTestVersion(actor, imported.versionId);
    expect(published.isImmutable).toBe(true);
    expect(published.status).toBe(TestVersionStatus.PUBLISHED);

    // Attempting to re-import or mutate the same published version must fail with ConflictError
    await expect(TestEngineService.importTestDefinition(actor, validTestDefinition)).rejects.toThrow(
      /is published and immutable/
    );
  });

  it('evaluates safe declarative conditional logic without eval()', () => {
    // EQUALS rule
    const ruleEquals = { operator: 'EQUALS' as const, field: 'Q_ATTEND', value: 'yes' };
    expect(TestEngineService.evaluateRule(ruleEquals, { Q_ATTEND: 'yes' })).toBe(true);
    expect(TestEngineService.evaluateRule(ruleEquals, { Q_ATTEND: 'no' })).toBe(false);

    // GREATER_THAN rule
    const ruleGt = { operator: 'GREATER_THAN' as const, field: 'Q_SCORE', value: 50 };
    expect(TestEngineService.evaluateRule(ruleGt, { Q_SCORE: 75 })).toBe(true);
    expect(TestEngineService.evaluateRule(ruleGt, { Q_SCORE: 30 })).toBe(false);

    // Compound AND rule
    const ruleAnd = {
      operator: 'AND' as const,
      rules: [
        { operator: 'EQUALS' as const, field: 'A', value: 1 },
        { operator: 'IN' as const, field: 'B', value: ['X', 'Y'] }
      ]
    };
    expect(TestEngineService.evaluateRule(ruleAnd, { A: 1, B: 'X' })).toBe(true);
    expect(TestEngineService.evaluateRule(ruleAnd, { A: 1, B: 'Z' })).toBe(false);
  });

  it('resolves localized text with English fallback', () => {
    const textObj = {
      en: 'Please proceed',
      nl: 'Ga alstublieft verder',
      pap: 'Por fabor sigui',
      es: 'Por favor continúe'
    };

    expect(TestEngineService.resolveLocale(textObj, 'nl')).toBe('Ga alstublieft verder');
    expect(TestEngineService.resolveLocale(textObj, 'pap')).toBe('Por fabor sigui');
    expect(TestEngineService.resolveLocale(textObj, 'es')).toBe('Por favor continúe');
    // Non-existent requested language falls back to English
    expect(TestEngineService.resolveLocale(textObj, 'fr')).toBe('Please proceed');
  });
});
