# NAPOLI-01A — Scoring Engine Specification

## 1. Architectural Principles
- **Decoupled Workflow**: Assessment completion and scoring execution run as separate lifecycles. An assessment can be `Completed` by a client while its scoring state is `Pending Scoring`.
- **Deterministic & Auditable**: All mathematical scoring algorithms, scale mappings, and norm conversion tables are strictly deterministic. The engine records the exact scoring definition ID, algorithm version, and raw values alongside computed results.
- **Traceable Clinical Oversight**: Diagnostic conclusions and clinical evaluations are never fabricated. Automated scoring generates statistical indices and norm distributions; clinical interpretations require explicit sign-off by a licensed Scoring Professional.

---

## 2. Scoring Paradigms

```mermaid
flowchart TD
    subgraph Submission["Client Submission"]
        LockedAttempt["Submitted & Locked Assessment Attempt"]
    end

    subgraph EvaluationRouter["Evaluation Routing"]
        CheckType{"Scoring Type"}
    end

    subgraph AutoEngine["Deterministic Calculation Engine"]
        RawSum["Compute Raw Item Sums"]
        ReverseCheck["Apply Reverse-Scoring Flags"]
        Weighting["Apply Question Weight Multipliers"]
        NormLookup["Map to Normative Tables (Mean, SD, T-Score, Percentile)"]
    end

    subgraph ManualQueue["Scoring Professional Review"]
        EvalWorkspace["Professional Evaluation Portal"]
        QualRating["Enter Qualitative / Projective Scores"]
        ClinicalNotes["Add Professional Clinical Observations"]
    end

    subgraph Approval["Sign-Off & Finalization"]
        SignOff{"Requires Approval?"}
        ReviewStage["Review by Senior Supervisor"]
        Finalize["Set Status: DONE -> Emit Result Report"]
    end

    LockedAttempt --> CheckType
    CheckType -->|AUTOMATIC| AutoEngine
    CheckType -->|MANUAL| ManualQueue
    CheckType -->|HYBRID| AutoEngine
    AutoEngine -->|HYBRID Feed| ManualQueue
    AutoEngine -->|AUTO Done| SignOff
    ManualQueue --> SignOff
    SignOff -->|Yes| ReviewStage
    ReviewStage --> Finalize
    SignOff -->|No| Finalize
```

---

## 3. Scoring Rules Specification (JSON Format)

```json
{
  "algorithm_version": "napoli-score-v1.0",
  "scoring_type": "HYBRID",
  "requires_approval": true,
  "scales": [
    {
      "id": "SCALE_ANXIETY",
      "name": {
        "en": "Somatic Anxiety",
        "nl": "Somatische Angst",
        "pap": "Ansiedat Somátiko",
        "es": "Ansiedad Somática"
      },
      "item_ids": ["Q001", "Q002", "Q005", "Q009"],
      "reverse_scored_items": ["Q005"],
      "weights": { "Q009": 1.5 },
      "missing_answer_policy": "PRORATE_IF_UNDER_20_PERCENT",
      "norm_tables": [
        {
          "group": "ADULT_GENERAL_2026",
          "raw_min": 0,
          "raw_max": 20,
          "mean": 8.4,
          "standard_deviation": 2.1,
          "conversion_type": "T_SCORE",
          "bands": [
            { "min_t": 0, "max_t": 44, "label": { "en": "Low", "nl": "Laag" }, "severity": "NORMAL" },
            { "min_t": 45, "max_t": 55, "label": { "en": "Average", "nl": "Gemiddeld" }, "severity": "NORMAL" },
            { "min_t": 56, "max_t": 65, "label": { "en": "Elevated", "nl": "Verhoogd" }, "severity": "MODERATE" },
            { "min_t": 66, "max_t": 100, "label": { "en": "Clinically Significant", "nl": "Klinisch Significant" }, "severity": "SEVERE" }
          ]
        }
      ]
    }
  ],
  "manual_scoring_dimensions": [
    {
      "id": "MANUAL_AFFECTIVE_COHERENCE",
      "title": { "en": "Affective Coherence & Narrative Congruence" },
      "min_rating": 1,
      "max_rating": 7,
      "rubric": {
        "1": { "en": "Markedly disorganized, fragmented" },
        "4": { "en": "Moderately coherent with occasional tangentiality" },
        "7": { "en": "Highly integrated, nuanced, and coherent" }
      }
    }
  ]
}
```

---

## 4. Standardized Conversions
- **Z-Score**: $Z = \frac{X - \mu}{\sigma}$
- **T-Score**: $T = 50 + 10 \cdot Z$
- **Percentile Rank**: Cumulative normal distribution $P = \Phi(Z) \cdot 100\%$
