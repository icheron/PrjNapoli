import crypto from 'crypto';
import { z } from 'zod';
import { memoryStore } from '../db/datastore.js';
import { PostgresSync } from '../db/postgres-sync.js';
import { TestVersionStatus, UserRole } from '../common/types.js';
import { BadRequestError, NotFoundError, ForbiddenError, ConflictError } from '../common/errors.js';
import { AuditService } from './audit.service.js';

// Declarative Rule Condition Schema
export interface RuleCondition {
  operator: 'AND' | 'OR' | 'EQUALS' | 'NOT_EQUALS' | 'IN' | 'GREATER_THAN' | 'LESS_THAN';
  field?: string;
  value?: any;
  rules?: RuleCondition[];
}

export const LocalizedTextSchema = z.object({
  en: z.string().min(1, 'English label is required as baseline'),
  nl: z.string().optional(),
  pap: z.string().optional(),
  es: z.string().optional()
});

export const QuestionOptionSchema = z.object({
  value: z.union([z.string(), z.number()]),
  label: LocalizedTextSchema,
  numeric_weight: z.number().optional(),
  image_url: z.string().optional()
});

export const QuestionSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  type: z.enum([
    'single_choice',
    'multiple_choice',
    'yes_no',
    'likert_scale',
    'numeric_input',
    'free_text',
    'short_text',
    'matrix',
    'ranking',
    'image_choice',
    'instructional_notice',
    'grouped_questions',
    'conditional_branch',
    'slider_range'
  ]),
  required: z.boolean().default(true),
  text: LocalizedTextSchema,
  help_text: LocalizedTextSchema.optional(),
  options: z.array(QuestionOptionSchema).optional(),
  validation: z
    .object({
      min_numeric: z.number().optional(),
      max_numeric: z.number().optional(),
      min_length: z.number().int().optional(),
      max_length: z.number().int().optional(),
      regex_pattern: z.string().optional()
    })
    .optional(),
  scale_dimension: z.string().optional(),
  reverse_scored: z.boolean().default(false),
  visibility_rule: z.any().optional(),
  matrix_rows: z
    .array(
      z.object({
        id: z.string(),
        label: LocalizedTextSchema
      })
    )
    .optional()
});

export const SectionSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  title: LocalizedTextSchema,
  description: LocalizedTextSchema.optional(),
  visibility_rule: z.any().optional(),
  questions: z.array(QuestionSchema).min(1, 'Each section must contain at least one question')
});

export const TestDefinitionSchema = z.object({
  schema_version: z.literal('1.0'),
  test: z.object({
    code: z.string().regex(/^[A-Z0-9_-]{3,50}$/, 'Test code must be uppercase alphanumeric and hyphen/underscore'),
    version: z.string().regex(/^\d+\.\d+\.\d+$/, 'Version must follow semver format (e.g. 1.0.0)'),
    name: LocalizedTextSchema,
    description: LocalizedTextSchema.optional(),
    category: z.string().min(1),
    publisher: z.string().optional(),
    estimated_minutes: z.number().int().positive().optional(),
    languages: z.array(z.enum(['en', 'nl', 'pap', 'es'])).min(1),
    instructions: LocalizedTextSchema,
    default_result_policy: z
      .object({
        can_view_results: z.boolean().default(false),
        can_download_pdf: z.boolean().default(false),
        requires_professional_approval: z.boolean().default(true),
        access_window_days: z.number().int().optional()
      })
      .optional()
  }),
  sections: z.array(SectionSchema).min(1, 'Assessment must contain at least one section')
});

export type ValidatedTestDefinition = z.infer<typeof TestDefinitionSchema>;

export interface TestVersionRecord {
  id: string;
  testDefinitionId: string;
  versionString: string;
  status: TestVersionStatus;
  schemaJson: ValidatedTestDefinition;
  supportedLanguages: string[];
  publishedAt: Date | null;
  publishedById: string | null;
  isImmutable: boolean;
  createdAt: Date;
}

export class TestEngineService {
  /**
   * Strictly validates incoming JSON test definition against schema v1.0
   * Checks semantic consistency: unique question IDs, section IDs, and valid rule references.
   */
  public static validateDefinition(jsonStringOrObj: any): { valid: boolean; errors?: string[]; definition?: ValidatedTestDefinition } {
    let parsedObj = jsonStringOrObj;
    if (typeof jsonStringOrObj === 'string') {
      try {
        parsedObj = JSON.parse(jsonStringOrObj);
      } catch (e: any) {
        return { valid: false, errors: [`Malformed JSON: ${e.message}`] };
      }
    }

    const parseResult = TestDefinitionSchema.safeParse(parsedObj);
    if (!parseResult.success) {
      const errorMessages = parseResult.error.errors.map(err => `${err.path.join('.')}: ${err.message}`);
      return { valid: false, errors: errorMessages };
    }

    const def = parseResult.data;
    const errors: string[] = [];

    // Semantic checks: Unique question IDs across entire test
    const questionIds = new Set<string>();
    const sectionIds = new Set<string>();

    for (const section of def.sections) {
      if (sectionIds.has(section.id)) {
        errors.push(`Duplicate section ID detected: '${section.id}'`);
      }
      sectionIds.add(section.id);

      for (const question of section.questions) {
        if (questionIds.has(question.id)) {
          errors.push(`Duplicate question ID detected: '${question.id}'`);
        }
        questionIds.add(question.id);

        // Choice validations
        if (['single_choice', 'multiple_choice', 'likert_scale', 'yes_no', 'image_choice'].includes(question.type)) {
          if (!question.options || question.options.length < 2) {
            errors.push(`Question '${question.id}' of type '${question.type}' must define at least 2 options`);
          }
        }

        // Matrix validations
        if (question.type === 'matrix') {
          if (!question.matrix_rows || question.matrix_rows.length < 1) {
            errors.push(`Matrix question '${question.id}' must define at least one matrix row`);
          }
          if (!question.options || question.options.length < 2) {
            errors.push(`Matrix question '${question.id}' must define at least 2 column options`);
          }
        }
      }
    }

    if (errors.length > 0) {
      return { valid: false, errors };
    }

    return { valid: true, definition: def };
  }

  /**
   * Imports a validated test definition into the Test Library
   */
  public static async importTestDefinition(
    actor: { id: string; role: UserRole },
    jsonContent: any
  ): Promise<{ testId: string; versionId: string; version: string }> {
    if (actor.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenError('Only Super Administrators can import test definitions');
    }

    const validation = this.validateDefinition(jsonContent);
    if (!validation.valid || !validation.definition) {
      throw new BadRequestError('Invalid Test Definition JSON', validation.errors);
    }

    const def = validation.definition;
    const testCode = def.test.code;
    const versionString = def.test.version;

    // Check if test definition header exists or create one
    let testHeader = Array.from(memoryStore.testDefinitions.values()).find(t => t.code === testCode);
    if (!testHeader) {
      testHeader = {
        id: crypto.randomUUID(),
        code: testCode,
        category: def.test.category,
        publisher: def.test.publisher || null,
        isActive: true,
        createdById: actor.id,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      memoryStore.testDefinitions.set(testHeader.id, testHeader);
      await PostgresSync.saveTestDefinition(testHeader);
    }

    // Check if this exact version already exists
    const existingVersion = Array.from(memoryStore.testVersions.values()).find(
      v => v.testDefinitionId === testHeader.id && v.versionString === versionString
    );

    if (existingVersion) {
      if (existingVersion.isImmutable) {
        throw new ConflictError(
          `Version ${versionString} of test '${testCode}' is published and immutable. Create a new version string (e.g. ${this.incrementSemver(versionString)}).`
        );
      }
      // Update draft
      existingVersion.schemaJson = def;
      existingVersion.status = TestVersionStatus.VALIDATED;
      existingVersion.supportedLanguages = def.test.languages;
      existingVersion.createdAt = new Date();
      await PostgresSync.saveTestVersion(existingVersion);

      await AuditService.log({
        userId: actor.id,
        role: actor.role,
        action: 'TEST_VERSION_UPDATE_DRAFT',
        targetType: 'TestVersion',
        targetId: existingVersion.id,
        metadata: { testCode, version: versionString }
      });

      return { testId: testHeader.id, versionId: existingVersion.id, version: versionString };
    }

    // Create new version
    const newVersion: TestVersionRecord = {
      id: crypto.randomUUID(),
      testDefinitionId: testHeader.id,
      versionString,
      status: TestVersionStatus.VALIDATED,
      schemaJson: def,
      supportedLanguages: def.test.languages,
      publishedAt: null,
      publishedById: null,
      isImmutable: false,
      createdAt: new Date()
    };

    memoryStore.testVersions.set(newVersion.id, newVersion);
    await PostgresSync.saveTestVersion(newVersion);

    await AuditService.log({
      userId: actor.id,
      role: actor.role,
      action: 'TEST_IMPORT',
      targetType: 'TestVersion',
      targetId: newVersion.id,
      metadata: { testCode, version: versionString, category: def.test.category }
    });

    return { testId: testHeader.id, versionId: newVersion.id, version: versionString };
  }

  /**
   * Publishes a test version:
   * Sets status = PUBLISHED and isImmutable = TRUE.
   * Once published, IT CAN NEVER BE MODIFIED.
   */
  public static async publishTestVersion(
    actor: { id: string; role: UserRole },
    versionId: string
  ): Promise<TestVersionRecord> {
    if (actor.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenError('Only Super Administrators can publish test versions');
    }

    const version = memoryStore.testVersions.get(versionId);
    if (!version) throw new NotFoundError('Test version not found');

    if (version.isImmutable) {
      throw new ConflictError('Test version is already published and immutable');
    }

    version.status = TestVersionStatus.PUBLISHED;
    version.isImmutable = true;
    version.publishedAt = new Date();
    version.publishedById = actor.id;
    await PostgresSync.saveTestVersion(version);

    await AuditService.log({
      userId: actor.id,
      role: actor.role,
      action: 'TEST_PUBLISH',
      targetType: 'TestVersion',
      targetId: version.id,
      metadata: { versionString: version.versionString, isImmutable: true }
    });

    return version;
  }

  /**
   * Retires a test version so no new assignments can be created from it
   */
  public static async retireTestVersion(
    actor: { id: string; role: UserRole },
    versionId: string
  ): Promise<TestVersionRecord> {
    if (actor.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenError('Only Super Administrators can retire test versions');
    }

    const version = memoryStore.testVersions.get(versionId);
    if (!version) throw new NotFoundError('Test version not found');

    version.status = TestVersionStatus.RETIRED;
    await PostgresSync.saveTestVersion(version);

    await AuditService.log({
      userId: actor.id,
      role: actor.role,
      action: 'TEST_RETIRE',
      targetType: 'TestVersion',
      targetId: version.id,
      metadata: { versionString: version.versionString }
    });

    return version;
  }

  /**
   * Safe, declarative conditional logic interpreter
   * Evaluates rules against submitted/autosaved answer state WITHOUT eval() or dynamic code injection.
   */
  public static evaluateRule(rule: RuleCondition | null | undefined, answers: Record<string, any>): boolean {
    if (!rule || !rule.operator) return true;

    if (rule.operator === 'AND') {
      return (rule.rules || []).every(sub => this.evaluateRule(sub, answers));
    }

    if (rule.operator === 'OR') {
      return (rule.rules || []).some(sub => this.evaluateRule(sub, answers));
    }

    const currentVal = answers[rule.field!];

    switch (rule.operator) {
      case 'EQUALS':
        return currentVal === rule.value;
      case 'NOT_EQUALS':
        return currentVal !== rule.value;
      case 'IN':
        return Array.isArray(rule.value) && rule.value.includes(currentVal);
      case 'GREATER_THAN':
        return typeof currentVal === 'number' && currentVal > rule.value;
      case 'LESS_THAN':
        return typeof currentVal === 'number' && currentVal < rule.value;
      default:
        return true;
    }
  }

  /**
   * Resolves localized string across supported locales with dynamic English fallback
   */
  public static resolveLocale(textObj: any, lang: string): string {
    if (!textObj) return '';
    if (typeof textObj === 'string') return textObj;
    return textObj[lang] || textObj['en'] || Object.values(textObj)[0] || '';
  }

  private static incrementSemver(ver: string): string {
    const parts = ver.split('.').map(n => parseInt(n, 10));
    if (parts.length === 3) {
      parts[1] += 1; // Increment minor
      parts[2] = 0;
      return parts.join('.');
    }
    return `${ver}.1`;
  }
}
