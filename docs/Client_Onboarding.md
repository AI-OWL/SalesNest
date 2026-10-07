# Client onboarding

Company setup is document-first. The person setting up the company uploads materials the team already has, and SalesNest reads those files and fills Company Information. A sales rep who is invited later does not go through this. They join the company that was already set up.

## Who goes where

| Who | What they do |
| --- | --- |
| Company admin or first-time setup | Four-step company onboarding at `/onboarding/team` |
| Owner with more than one store | Name the stores, choose who fills each one in, then the same document upload |
| Sales rep | Invited into an existing company. They skip company onboarding |
| Someone choosing “just me” on the welcome screen | Sent to a demo request. The live setup path is the company upload |

## Workflow

1. **Upload.** The admin drops files, or types a note, into seven topics. A note in a topic counts the same as a file for that topic.
2. **Analyze.** The server reads every file and note in the background. The screen only waits for the finished result. It does not re-run the model each time the admin clicks Next.
3. **Review.** The admin checks the filled Company Information. Anything the documents did not cover is marked as a gap. If the company profile is at least **80%** complete, they can continue. If not, they get an email asking for the missing pieces and can upload more.
4. **Welcome.** Onboarding is marked complete and they enter the workspace.

An owner does one extra step first: list each store, then choose **I’ll do this**, **invite a manager by email**, or **later**. Each store that they fill in themselves uses the same four steps.

## What we need from the client

These are business documents, not technical specs. One file or a short note per topic is enough. The seventh topic has no required profile fields, but the completeness check still looks for something in that tab.

| Topic | What to include | Typical files |
| --- | --- | --- |
| Company | Name, industry, niche, who you are | Pitch deck, about page, one-pager, org chart |
| Product | What you sell, features, how you charge | Product sheet, pricing page, feature list, demo script |
| Ideal customer | Who buys, their role, pains, what triggers a deal | Persona, ICP brief, market notes |
| Objections | What buyers push back on, and the reply | Battle card, objection guide, competitor notes |
| Sales process | How a deal moves, scripts, cycle length, deal size | Playbook, discovery guide, closing script |
| Team and training | How good reps work, metrics, values, what new hires should not say | Onboarding deck, coaching notes, values doc |
| Anything else | Extra context that does not fit above | Case study, regional note, internal memo |

Typed notes on a field are capped at **400 words**. Longer material should be a file.

The model then fills these answers from that material:

- Company name, industry, and niche
- Team structure and geography
- Buyer, pains, objections, and trigger events
- Pitch, features, pricing, and competitors
- Sales motion, deal size, cycle length, and scripts
- Top-performer habits, metrics, and why new hires struggle
- Values, the week-one story, and topics reps must avoid

A value is filled in automatically only when the model is confident it came from the upload (about **78%**, and **85%** for the company name). Weaker matches are shown as suggestions. Each filled line keeps the file name and page it came from.

## How the reading is automated

**Non-technical.** The admin does not type the company profile by hand. They attach the documents they already use. The review screen is the only place they confirm or correct the result. Missing topics trigger a follow-up email instead of blocking them on a long form.

**Technical.** Each upload is read, split into chunks, and searched:

- **PDF and Word** are read with the built-in reader.
- **PowerPoint, Excel, HTML, and images** (including a scanned PDF) need the Docling reader. If that reader is not installed, those types cannot be read and the pipeline stays on PDF and Word.
- Small uploads (about **20,000 tokens**, roughly a short deck plus a few notes) are read in one pass.
- Larger uploads are embedded and searched, then the model extracts one topic group at a time.
- A separate, older extract used by a few screens accepts **PDF or Word only, up to 10 MB**.

## Size and count

| Rule | Limit |
| --- | --- |
| Files in one company ingest | **10** |
| Size of each of those files | **100 MB** |
| Older PDF/Word extract on some screens | **10 MB**, PDF or DOCX only |
| Typed answer on a field | **400 words** |
| Docling read time per file | Up to **10 minutes** |
| Accepted types | pdf, docx, pptx, ppt, xlsx, html, png, jpg, jpeg, tiff, bmp, gif |

A pitch deck, a pricing one-pager, a persona, an objection guide, and a short playbook are enough to start. The review step shows what is still missing.

## Where this lives

| Piece | Location |
| --- | --- |
| Company upload flow | `frontend/src/features/onboarding/SimplifiedTeamOnboardingFlow.tsx` |
| Owner store step | `frontend/src/features/onboarding/OwnerOnboardingFlow.tsx` |
| Topic list | `frontend/src/features/onboarding/teamDocumentUploadSections.ts` |
| Accepted file types | `frontend/src/features/onboarding/teamOnboardingDocAttach.tsx` |
| Read, search, and fill | `apps/api/app/features/onboarding_rag/` |
| Fields the model fills | `apps/api/app/features/onboarding_rag/field_registry.py` |
| Gap check and 80% bar | `apps/api/app/features/onboarding_rag/gap_check.py` |
| File size and count | `apps/api/app/core/config.py` (`ONBOARDING_RAG_MAX_UPLOAD_MB`, `ONBOARDING_RAG_MAX_FILES`) |
