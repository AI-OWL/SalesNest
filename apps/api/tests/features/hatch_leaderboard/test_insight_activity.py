from app.features.gamification.dto import LeaderboardInsightStats
from app.features.hatch_leaderboard.leaderboard_ai import strip_brand
from app.features.hatch_leaderboard.routes import has_training_activity, team_axes


def test_strip_brand_removes_product_name_from_generated_copy():
    out = strip_brand(
        {
            "headline": "Top Performer in Hatch Sales Training",
            "deep_dive": [{"title": "Hatch's pace", "body": "Ahead of the cohort on Hatch XP"}],
            "rank": 2,
        }
    )
    assert out == {
        "headline": "Top Performer in Sales Training",
        "deep_dive": [{"title": "pace", "body": "Ahead of your team on XP"}],
        "rank": 2,
    }


def test_team_axes_never_hand_the_model_the_word_cohort():
    assert team_axes([{"key": "xp", "label": "Training XP", "you": 80, "cohort": 55}]) == [
        {"label": "Training XP", "you": 80, "team_average": 55}
    ]


def test_no_activity_means_no_generated_insight():
    assert has_training_activity(None) is False
    assert has_training_activity(LeaderboardInsightStats(rank=2)) is False
    assert has_training_activity(LeaderboardInsightStats(scored_sessions=1)) is True
    assert has_training_activity(LeaderboardInsightStats(hatch_xp=40)) is True
    assert has_training_activity(LeaderboardInsightStats(blocks_completed=3)) is True
