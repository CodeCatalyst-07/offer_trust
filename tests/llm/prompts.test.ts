import { describe, expect, it } from 'vitest';
import {
  buildExplanationUserPrompt,
  buildExtractionUserPrompt,
  EXPLANATION_SYSTEM_PROMPT_V1,
  EXTRACTION_REPAIR_PROMPT,
  EXTRACTION_SYSTEM_PROMPT_V1,
  PROMPT_VERSIONS,
} from '../../src/llm/prompts.js';

describe('Prompt Snapshot & Integrity Suite', () => {
  it('pins EXTRACTION_SYSTEM_PROMPT_V1', () => {
    expect(EXTRACTION_SYSTEM_PROMPT_V1).toMatchSnapshot();
  });

  it('pins EXPLANATION_SYSTEM_PROMPT_V1', () => {
    expect(EXPLANATION_SYSTEM_PROMPT_V1).toMatchSnapshot();
  });

  it('pins EXTRACTION_REPAIR_PROMPT', () => {
    expect(EXTRACTION_REPAIR_PROMPT).toMatchSnapshot();
  });

  it('pins PROMPT_VERSIONS constants', () => {
    expect(PROMPT_VERSIONS).toEqual({
      EXTRACTION_V1: 'extraction_v1',
      EXPLANATION_V1: 'explanation_v1',
    });
  });

  it('formats buildExtractionUserPrompt with letter delimiters', () => {
    const userPrompt = buildExtractionUserPrompt('Sample letter text');
    expect(userPrompt).toContain('<<<LETTER>>>\nSample letter text\n<<<END_LETTER>>>');
    expect(userPrompt).toMatchSnapshot();
  });

  it('formats buildExplanationUserPrompt with language directive', () => {
    const promptEn = buildExplanationUserPrompt('{"findings": true}', 'en');
    expect(promptEn).toContain('English');
    expect(promptEn).toMatchSnapshot();

    const promptHi = buildExplanationUserPrompt('{"findings": true}', 'hi');
    expect(promptHi).toContain('Hindi');
    expect(promptHi).toMatchSnapshot();
  });
});
