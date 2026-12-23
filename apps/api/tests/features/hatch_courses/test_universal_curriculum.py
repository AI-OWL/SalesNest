from app.features.hatch_courses.universal_curriculum import (
    canonical_module_title,
    classify_skeleton,
)


def test_product_module_maps_to_solutions():
    assert (
        canonical_module_title("GMC SUV Features", "Compare trims for a family buyer")
        == "Solutions You Provide"
    )


def test_unknown_title_stays_unmapped():
    assert canonical_module_title("Quarterly planning notes") is None


def test_canonical_title_is_used_once():
    modules = classify_skeleton(
        [
            {"title": "GMC SUV Features", "description": "Vehicle lineup"},
            {"title": "Sierra trim comparison", "description": "Product differences"},
        ]
    )
    assert modules[0]["title"] == "Solutions You Provide"
    assert modules[1]["title"] == "Sierra trim comparison"
