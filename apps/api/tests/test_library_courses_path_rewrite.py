from app.middleware.library_courses_path_rewrite import rewrite_library_courses_path


def test_list_and_create_aliases():
    assert rewrite_library_courses_path("/api/library/courses", "GET") == "/api/hatch/courses/list"
    assert rewrite_library_courses_path("/api/library/courses/", "GET") == "/api/hatch/courses/list"
    assert (
        rewrite_library_courses_path("/api/library/courses", "POST") == "/api/hatch/courses/create"
    )


def test_course_id_and_nested_aliases():
    cid = "36cfe443-c0fb-4deb-9a5b-fa723aa575b6"
    assert (
        rewrite_library_courses_path(f"/api/library/courses/{cid}", "GET")
        == f"/api/hatch/courses/{cid}"
    )
    assert (
        rewrite_library_courses_path(f"/api/library/courses/{cid}/modules", "POST")
        == f"/api/hatch/courses/{cid}/modules"
    )


def test_unrelated_paths_unchanged():
    assert (
        rewrite_library_courses_path("/api/hatch/courses/list", "GET") == "/api/hatch/courses/list"
    )
    assert rewrite_library_courses_path("/api/notifications", "GET") == "/api/notifications"
