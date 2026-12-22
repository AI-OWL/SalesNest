-- Seed Adaptive Review: 2 courses, ~12 concepts (with cross-course prereqs), ~30 items,
-- and authored questions (approved). Idempotent via fixed UUIDs.
--
-- Usage (after adaptive_review migration):
--   psql "$DIRECT_URL" -f apps/api/sql/seed_adaptive_review.sql
-- Or: PYTHONPATH=. python scripts/seed_adaptive_review.py --apply
--
-- Requires at least one organization. Uses the first org by created_at.

DO $$
DECLARE
    v_org UUID;
    -- Courses
    c1 UUID := 'a1000000-0000-4000-8000-000000000001';
    c2 UUID := 'a1000000-0000-4000-8000-000000000002';
    -- Modules (lessons)
    m1 UUID := 'a2000000-0000-4000-8000-000000000001';
    m2 UUID := 'a2000000-0000-4000-8000-000000000002';
    m3 UUID := 'a2000000-0000-4000-8000-000000000003';
    m4 UUID := 'a2000000-0000-4000-8000-000000000004';
    -- Concepts c01..c12
    k01 UUID := 'a3000000-0000-4000-8000-000000000001';
    k02 UUID := 'a3000000-0000-4000-8000-000000000002';
    k03 UUID := 'a3000000-0000-4000-8000-000000000003';
    k04 UUID := 'a3000000-0000-4000-8000-000000000004';
    k05 UUID := 'a3000000-0000-4000-8000-000000000005';
    k06 UUID := 'a3000000-0000-4000-8000-000000000006';
    k07 UUID := 'a3000000-0000-4000-8000-000000000007';
    k08 UUID := 'a3000000-0000-4000-8000-000000000008';
    k09 UUID := 'a3000000-0000-4000-8000-000000000009';
    k10 UUID := 'a3000000-0000-4000-8000-00000000000a';
    k11 UUID := 'a3000000-0000-4000-8000-00000000000b';
    k12 UUID := 'a3000000-0000-4000-8000-00000000000c';
    i UUID;
    q UUID;
BEGIN
    SELECT id INTO v_org FROM organizations ORDER BY created_at NULLS LAST LIMIT 1;
    IF v_org IS NULL THEN
        RAISE EXCEPTION 'seed_adaptive_review: no organization found';
    END IF;

    INSERT INTO hatch_courses (id, organization_id, title, description, status, version, is_active)
    VALUES
        (c1, v_org, 'AR Seed: Discovery Fundamentals', 'Adaptive-review seed course A', 'published', '1', TRUE),
        (c2, v_org, 'AR Seed: Objection Handling', 'Adaptive-review seed course B', 'published', '1', TRUE)
    ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, status = 'published', is_active = TRUE;

    INSERT INTO hatch_modules (id, course_id, title, description, order_index, status)
    VALUES
        (m1, c1, 'Opening & Rapport', 'Lesson 1', 0, 'ready'),
        (m2, c1, 'Needs Discovery', 'Lesson 2', 1, 'ready'),
        (m3, c2, 'Price Objections', 'Lesson 1', 0, 'ready'),
        (m4, c2, 'Competitor Objections', 'Lesson 2', 1, 'ready')
    ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, status = 'ready';

    -- Concepts (12)
    INSERT INTO ar_concepts (id, organization_id, course_id, name, description) VALUES
        (k01, v_org, c1, 'Rapport openers', 'First 30 seconds of a call'),
        (k02, v_org, c1, 'SPIN questioning', 'Situation/Problem/Implication/Need-payoff'),
        (k03, v_org, c1, 'Active listening cues', 'Verbal and nonverbal confirmations'),
        (k04, v_org, c1, 'Pain vs priority', 'Separating stated pain from buying priority'),
        (k05, v_org, c1, 'Next-step framing', 'Locking a concrete follow-up'),
        (k06, v_org, c1, 'Qualification basics', 'BANT-light checks'),
        (k07, v_org, c2, 'Price anchor response', 'Acknowledge + reframe value'),
        (k08, v_org, c2, 'Budget timeline', 'When to discuss budget'),
        (k09, v_org, c2, 'Competitor fair compare', 'Honest differentiation'),
        (k10, v_org, c2, 'Stall breakers', 'Moving past "send info"'),
        (k11, v_org, c2, 'Risk reversal', 'Trials, guarantees, proof'),
        (k12, v_org, c2, 'Executive summary ask', 'Getting to a decision maker')
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description;

    -- Cross-course prerequisites: objection concepts need discovery fundamentals
    INSERT INTO ar_concept_prerequisites (concept_id, prerequisite_id) VALUES
        (k07, k04), (k07, k05),
        (k08, k06),
        (k09, k02), (k09, k04),
        (k10, k05),
        (k11, k07),
        (k12, k05), (k12, k06)
    ON CONFLICT DO NOTHING;

    -- ~30 knowledge items (loop helper via unnest)
    -- Item UUIDs a4000000-...-001 .. 030
    FOR i IN 1..30 LOOP
        INSERT INTO ar_knowledge_items (
            id, organization_id, course_id, lesson_id, title, source_text, difficulty, status
        ) VALUES (
            ('a4000000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid,
            v_org,
            CASE WHEN i <= 15 THEN c1 ELSE c2 END,
            CASE
                WHEN i <= 8 THEN m1
                WHEN i <= 15 THEN m2
                WHEN i <= 23 THEN m3
                ELSE m4
            END,
            CASE
                WHEN i <= 15 THEN 'Discovery item ' || i
                ELSE 'Objection item ' || (i - 15)
            END,
            CASE
                WHEN i <= 15 THEN
                    'In discovery, reps should clarify priorities before pitching. Item ' || i
                    || ': ask open questions, confirm pain, and agree a next step.'
                ELSE
                    'When handling objections, acknowledge, isolate, and reframe with proof. Item '
                    || (i - 15) || ': never argue price; trade on value and risk reversal.'
            END,
            1 + ((i - 1) % 5),
            'published'
        )
        ON CONFLICT (id) DO UPDATE
        SET title = EXCLUDED.title,
            source_text = EXCLUDED.source_text,
            difficulty = EXCLUDED.difficulty,
            status = 'published',
            course_id = EXCLUDED.course_id,
            lesson_id = EXCLUDED.lesson_id;
    END LOOP;

    -- Link items to concepts (round-robin within course)
    DELETE FROM ar_item_concepts
    WHERE item_id IN (
        SELECT id FROM ar_knowledge_items
        WHERE id::text LIKE 'a4000000-0000-4000-8000-%'
    );

    INSERT INTO ar_item_concepts (item_id, concept_id)
    SELECT
        ('a4000000-0000-4000-8000-' || lpad(to_hex(n), 12, '0'))::uuid,
        CASE
            WHEN n <= 15 THEN
                (ARRAY[k01, k02, k03, k04, k05, k06])[1 + ((n - 1) % 6)]
            ELSE
                (ARRAY[k07, k08, k09, k10, k11, k12])[1 + ((n - 16) % 6)]
        END
    FROM generate_series(1, 30) AS n;

    -- Secondary concept tags for cross-course synthesis candidates
    INSERT INTO ar_item_concepts (item_id, concept_id)
    VALUES
        (('a4000000-0000-4000-8000-' || lpad(to_hex(16), 12, '0'))::uuid, k04),
        (('a4000000-0000-4000-8000-' || lpad(to_hex(20), 12, '0'))::uuid, k02),
        (('a4000000-0000-4000-8000-' || lpad(to_hex(25), 12, '0'))::uuid, k05)
    ON CONFLICT DO NOTHING;

    -- Authored questions: at least 2 formats per first 20 items
    DELETE FROM ar_questions
    WHERE id::text LIKE 'a5000000-0000-4000-8000-%';

    FOR i IN 1..20 LOOP
        -- mcq_single
        q := ('a5000000-0000-4000-8000-' || lpad(to_hex(i * 2 - 1), 12, '0'))::uuid;
        INSERT INTO ar_questions (id, item_id, format, prompt, payload, explanation, difficulty, source, review_status, quality_score)
        VALUES (
            q,
            ('a4000000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid,
            'mcq_single',
            'What is the best next move for knowledge item ' || i || '?',
            jsonb_build_object(
                'options', jsonb_build_array(
                    'Pitch immediately',
                    'Clarify priority and confirm next step',
                    'Argue on price',
                    'End the call'
                ),
                'answer_index', 1,
                'hints', jsonb_build_array('Think discovery before pitch', 'Confirm a concrete follow-up')
            ),
            'Clarify priority and lock a next step before pitching.',
            2,
            'authored',
            'approved',
            0.95
        );

        -- true_false or fill_blank alternating
        q := ('a5000000-0000-4000-8000-' || lpad(to_hex(i * 2), 12, '0'))::uuid;
        IF i % 2 = 1 THEN
            INSERT INTO ar_questions (id, item_id, format, prompt, payload, explanation, difficulty, source, review_status, quality_score)
            VALUES (
                q,
                ('a4000000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid,
                'true_false',
                'True or false: you should reframe value before debating list price (item ' || i || ').',
                jsonb_build_object('answer', true, 'hints', jsonb_build_array('Acknowledge then reframe')),
                'Acknowledge the concern, then reframe with value and proof.',
                1,
                'authored',
                'approved',
                0.9
            );
        ELSE
            INSERT INTO ar_questions (id, item_id, format, prompt, payload, explanation, difficulty, source, review_status, quality_score)
            VALUES (
                q,
                ('a4000000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid,
                'fill_blank',
                'Fill in: Before pitching, confirm the buyer''s _____.',
                jsonb_build_object(
                    'blanks', jsonb_build_array('priority'),
                    'accept', jsonb_build_array('priority', 'priorities', 'buying priority'),
                    'hints', jsonb_build_array('What matters most to them right now?')
                ),
                'Confirm priority (what matters most) before pitching.',
                2,
                'authored',
                'approved',
                0.9
            );
        END IF;
    END LOOP;

    -- Extra application + short_text for items 21-30
    FOR i IN 21..30 LOOP
        q := ('a5000000-0000-4000-8000-' || lpad(to_hex(40 + (i - 20)), 12, '0'))::uuid;
        INSERT INTO ar_questions (id, item_id, format, prompt, payload, explanation, difficulty, source, review_status, quality_score)
        VALUES (
            q,
            ('a4000000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid,
            'scenario_choice',
            'A prospect says "Your price is too high." Best response?',
            jsonb_build_object(
                'scenario', 'Late-stage demo; budget concern surfaces.',
                'options', jsonb_build_array(
                    'Discount 20% immediately',
                    'Acknowledge, isolate if price is the only issue, then reframe value',
                    'Hang up',
                    'Change the subject to weather'
                ),
                'answer_index', 1,
                'hints', jsonb_build_array('Isolate before negotiating')
            ),
            'Acknowledge, isolate, reframe — do not lead with a discount.',
            3,
            'authored',
            'approved',
            0.92
        );
    END LOOP;

    RAISE NOTICE 'seed_adaptive_review: org=% courses=2 concepts=12 items=30 questions seeded', v_org;
END $$;
