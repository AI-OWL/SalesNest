"""
Onboarding RAG autofill.

Schema-guided, field-level retrieval + structured extraction that pre-fills the team
onboarding wizard from uploaded documents (Docling), scraped sites, and pasted notes.

Pipeline: extract -> chunk -> embed (pgvector) -> per-field-group retrieval ->
batched LLM extraction -> AutofillMap (value + confidence + source citations).
"""
