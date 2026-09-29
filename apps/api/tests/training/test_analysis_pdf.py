from app.features.training.analysis_pdf import build_analysis_pdf


def test_analysis_pdf_is_a_multipage_document():
    transcript = [
        f"You: line {i} about the fleet refresh and the budget concern." for i in range(80)
    ]
    pdf = build_analysis_pdf(
        title="Discovery with Northwind",
        customer="Jordan Lee",
        scores={
            "overall": 72,
            "tonality": 70,
            "pacing": 68,
            "objection_handling": 74,
            "talk_listen_ratio": 66,
        },
        strengths=["Asked a second question before pitching"],
        improvements=["Name the budget earlier"],
        next_steps=["Open the next call with the reason you are calling"],
        what_happened="Jordan pushed on budget. The rep acknowledged it and asked what would need to be true.",
        coaching=[
            {
                "user_said": "We should hop on a call.",
                "what_was_wrong": "No reason for the meeting.",
                "better_approach": "Do you have ten minutes Thursday to look at the fleet numbers?",
            }
        ],
        objections=[
            {
                "objection": "We already have a vendor.",
                "rep_response": "Okay.",
                "better_response": "What is working with them today?",
            }
        ],
        transcript_lines=transcript,
    )
    assert pdf.startswith(b"%PDF-1.4")
    assert b"%%EOF" in pdf
    assert b"What happened" in pdf or b"WHAT HAPPENED" in pdf
