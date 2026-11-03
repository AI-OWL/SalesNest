from types import SimpleNamespace

from app.lib.hatch_human_copy import humanize_hatch_block_row, humanize_hatch_course_tree


def test_humanize_hatch_course_tree():
    block = SimpleNamespace(
        title="Follow-up — intro",
        content={"body": "Point-one"},
        order_index=0,
    )
    module = SimpleNamespace(
        title="Discovery skills",
        description="Learn follow-up",
        milestone_call_config=None,
        assessment_quiz_config=None,
        module_metadata={},
        content_blocks=[block],
        order_index=0,
    )
    course = SimpleNamespace(
        title="Sales ramp — 2024",
        description="For new-hires",
        modules=[module],
    )
    stats = humanize_hatch_course_tree(course)
    assert stats["courses"] == 1
    assert ". 2024" in course.title or "2024" in course.title
    assert "Follow up" in block.title
    assert block.content["body"] == "Point one"


def test_humanize_hatch_block_row_no_op_on_empty():
    block = SimpleNamespace(title=None, content=None)
    assert humanize_hatch_block_row(block) is False
