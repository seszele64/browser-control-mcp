# Specification: ml-api

## Overview

This capability enables on-device machine learning operations using Firefox 134+ ML API. It provides 5 tools for summarizing pages, classifying text, answering questions, extracting entities, and translating text.

## ADDED Requirements

### Requirement: summarize-page

The system SHALL allow generating a summary of page content using Firefox's on-device ML.

#### Scenario: Summarize page successfully
- **WHEN** the user provides a valid tab ID to summarize
- **THEN** the system SHALL extract page content, generate a summary, and return it

#### Scenario: Summarize with max length
- **WHEN** the user provides a maxLength parameter
- **THEN** the system SHALL limit the summary to that many characters: whole sentences are kept while they fit, a sentence that would overflow is dropped, and only when the first sentence alone exceeds maxLength is it hard-truncated to maxLength characters

#### Scenario: ML API not available
- **WHEN** the user attempts to use ML features on Firefox version below 134
- **THEN** the system SHALL return an error indicating ML is not available

---

### Requirement: classify-text

The system SHALL allow classifying text into categories using local ML.

#### Scenario: Classify text successfully
- **WHEN** the user provides text and a list of categories
- **THEN** the system SHALL return the most likely category with confidence score

#### Scenario: Classify with multiple matches
- **WHEN** the classification results in multiple plausible categories
- **THEN** the system SHALL return the highest confidence category

---

### Requirement: answer-question

The system SHALL allow answering questions based on provided context using local ML.

#### Scenario: Answer question successfully
- **WHEN** the user provides context and a question
- **THEN** the system SHALL return an answer derived from the context

#### Scenario: Answer with confidence
- **WHEN** the ML model provides confidence for the answer
- **THEN** the system SHALL include the confidence score in the response

---

### Requirement: extract-entities

The system SHALL allow extracting named entities from text using local ML. The ML token-classification model emits only `person`, `location`, `organization`, and `miscellaneous` (`PER`/`LOC`/`ORG`/`MISC`); `date` and `email` are recognized only by the heuristic fallback when ML is unavailable.

#### Scenario: Extract entities successfully
- **WHEN** the user provides text and optional entity types
- **THEN** the system SHALL return extracted entities with type and confidence

#### Scenario: Extract specific entity types
- **WHEN** the user specifies entity types (person, location, organization, miscellaneous)
- **THEN** the system SHALL only return those types

#### Scenario: Unsupported entity types with ML active
- **WHEN** the user requests only entity types unsupported by the ML model (date, email) while an ML engine is active
- **THEN** the system SHALL return an empty entities list (date/email come from the heuristic fallback only when ML is unavailable)

---

### Requirement: translate-text

The system SHALL allow translating text between languages using local ML.

#### Scenario: Translate with target language
- **WHEN** the user provides text and target language code
- **THEN** the system SHALL return translated text

#### Scenario: Auto-detect source language
- **WHEN** the user does not specify source language
- **THEN** the system SHALL auto-detect the source language

#### Scenario: Unsupported language pair
- **WHEN** the user requests an unsupported language pair
- **THEN** the system SHALL return an error indicating unsupported language
