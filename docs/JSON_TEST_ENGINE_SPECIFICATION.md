# NAPOLI-01A — Dynamic Test Engine Specification (JSON Schema v1.0)

## 1. Architectural Mandate
The Dynamic Test Engine enables licensed psychologists and platform administrators to import, validate, preview, and deploy standardized psychological assessments entirely through declarative JSON definitions.
- **Zero Recompilation**: Introducing a new assessment requires **no source code modification**, **no frontend bundle rebuild**, and **no server redeployment**.
- **Immutable Published Versions**: Once published, a test definition and its question bank are frozen. Any updates create an incremented semantic version (e.g., `1.0.0` -> `1.1.0`), ensuring active and historical assessment attempts remain coupled to the exact instrument taken.
- **Security & Sandboxing**: Arbitrary executable JavaScript, script tags, eval-based expressions, or dynamic DOM injection are strictly prohibited in test definitions. All conditional branching and validation use a safe, restricted declarative syntax.

---

## 2. Complete Test Definition JSON Schema (v1.0)

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "NapoliPsychologicalTestDefinition",
  "type": "object",
  "required": ["schema_version", "test", "sections"],
  "properties": {
    "schema_version": { "type": "string", "enum": ["1.0"] },
    "test": {
      "type": "object",
      "required": ["code", "version", "name", "category", "languages", "instructions"],
      "properties": {
        "code": { "type": "string", "pattern": "^[A-Z0-9_-]{3,50}$" },
        "version": { "type": "string", "pattern": "^\\d+\\.\\d+\\.\\d+$" },
        "name": { "$ref": "#/definitions/LocalizedText" },
        "description": { "$ref": "#/definitions/LocalizedText" },
        "category": { "type": "string" },
        "publisher": { "type": "string" },
        "estimated_minutes": { "type": "integer", "minimum": 1 },
        "languages": {
          "type": "array",
          "items": { "type": "string", "enum": ["en", "nl", "pap", "es"] },
          "minItems": 1
        },
        "instructions": { "$ref": "#/definitions/LocalizedText" },
        "default_result_policy": {
          "type": "object",
          "properties": {
            "can_view_results": { "type": "boolean" },
            "can_download_pdf": { "type": "boolean" },
            "requires_professional_approval": { "type": "boolean" },
            "access_window_days": { "type": "integer" }
          }
        }
      }
    },
    "sections": {
      "type": "array",
      "items": { "$ref": "#/definitions/Section" },
      "minItems": 1
    }
  },
  "definitions": {
    "LocalizedText": {
      "type": "object",
      "required": ["en"],
      "properties": {
        "en": { "type": "string" },
        "nl": { "type": "string" },
        "pap": { "type": "string" },
        "es": { "type": "string" }
      }
    },
    "Section": {
      "type": "object",
      "required": ["id", "title", "questions"],
      "properties": {
        "id": { "type": "string", "pattern": "^[a-zA-Z0-9_-]+$" },
        "title": { "$ref": "#/definitions/LocalizedText" },
        "description": { "$ref": "#/definitions/LocalizedText" },
        "visibility_rule": { "$ref": "#/definitions/RuleExpression" },
        "questions": {
          "type": "array",
          "items": { "$ref": "#/definitions/Question" },
          "minItems": 1
        }
      }
    },
    "Question": {
      "type": "object",
      "required": ["id", "type", "text"],
      "properties": {
        "id": { "type": "string", "pattern": "^[a-zA-Z0-9_-]+$" },
        "type": {
          "type": "string",
          "enum": [
            "single_choice",
            "multiple_choice",
            "yes_no",
            "likert_scale",
            "numeric_input",
            "free_text",
            "short_text",
            "matrix",
            "ranking",
            "image_choice",
            "instructional_notice",
            "grouped_questions",
            "conditional_branch",
            "slider_range"
          ]
        },
        "required": { "type": "boolean", "default": true },
        "text": { "$ref": "#/definitions/LocalizedText" },
        "help_text": { "$ref": "#/definitions/LocalizedText" },
        "options": {
          "type": "array",
          "items": {
            "type": "object",
            "required": ["value", "label"],
            "properties": {
              "value": { "type": ["string", "number"] },
              "label": { "$ref": "#/definitions/LocalizedText" },
              "numeric_weight": { "type": "number" },
              "image_url": { "type": "string" }
            }
          }
        },
        "validation": {
          "type": "object",
          "properties": {
            "min_numeric": { "type": "number" },
            "max_numeric": { "type": "number" },
            "min_length": { "type": "integer" },
            "max_length": { "type": "integer" },
            "regex_pattern": { "type": "string" }
          }
        },
        "scale_dimension": { "type": "string" },
        "reverse_scored": { "type": "boolean", "default": false },
        "visibility_rule": { "$ref": "#/definitions/RuleExpression" },
        "matrix_rows": {
          "type": "array",
          "items": {
            "type": "object",
            "required": ["id", "label"],
            "properties": {
              "id": { "type": "string" },
              "label": { "$ref": "#/definitions/LocalizedText" }
            }
          }
        }
      }
    },
    "RuleExpression": {
      "type": "object",
      "properties": {
        "operator": { "type": "string", "enum": ["AND", "OR", "EQUALS", "NOT_EQUALS", "IN", "GREATER_THAN", "LESS_THAN"] },
        "field": { "type": "string" },
        "value": {},
        "rules": {
          "type": "array",
          "items": { "$ref": "#/definitions/RuleExpression" }
        }
      }
    }
  }
}
```

---

## 3. Supported Question Types & Rendering Semantics

1. **`single_choice`**: Radio group with mutually exclusive selection.
2. **`multiple_choice`**: Checkbox group with min/max selection bounds.
3. **`yes_no`**: Binary toggle button with clear neutral state before interaction.
4. **`likert_scale`**: Horizontal gradient/numerical scale (e.g. 1 to 5: Strongly Disagree to Strongly Agree).
5. **`numeric_input`**: Restrained numeric input with min/max validation and step intervals.
6. **`free_text`**: Multiline text area for narrative responses with character counter and auto-expanding height.
7. **`short_text`**: Single line input field with optional regex pattern validation.
8. **`matrix`**: Two-dimensional table with rows (items) and columns (shared Likert scale).
9. **`ranking`**: Interactive drag-and-drop or numbered reordering of options.
10. **`image_choice`**: Visual choice cards with accessible captions.
11. **`instructional_notice`**: Read-only psychological instruction or disclaimer with an explicit "I have read and understood" acknowledgment checkbox.
12. **`grouped_questions`**: Logical container bundling related sub-questions under a unified vignette.
13. **`conditional_branch`**: Dynamically displayed dependent questions.
14. **`slider_range`**: Continuous visual slider with numeric endpoints.

---

## 4. Declarative Conditional Logic Engine
All conditional evaluation runs deterministically in both frontend (instant UI updates) and backend (answer validation):

```typescript
export interface RuleCondition {
  operator: 'AND' | 'OR' | 'EQUALS' | 'NOT_EQUALS' | 'IN' | 'GREATER_THAN' | 'LESS_THAN';
  field?: string;
  value?: any;
  rules?: RuleCondition[];
}

export function evaluateCondition(rule: RuleCondition, answers: Record<string, any>): boolean {
  if (rule.operator === 'AND') {
    return (rule.rules || []).every(subRule => evaluateCondition(subRule, answers));
  }
  if (rule.operator === 'OR') {
    return (rule.rules || []).some(subRule => evaluateCondition(subRule, answers));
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
```
