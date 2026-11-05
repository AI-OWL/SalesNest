"""Market news on the Flock: each company gets its own searches, lenses page exactly,
and nothing outside the viewer's dealers can be read or shared."""

from __future__ import annotations

import inspect
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from pydantic import ValidationError

import app.features.deal_feed.service as deal_feed_service
from app.features.deal_feed.errors import DealFeedError
from app.features.deal_feed.schemas import CreateDropBody, DropOut, NewsRefIn
from app.features.pulse.catalog import industry_config_key, news_sources, rss_urls, source_config
from app.features.pulse.errors import PulseError
from app.features.pulse.news import (
    NewsRow,
    clean_headline,
    company_news_queries,
    competitor_names,
    merge_pages,
    names_subject,
    news_card,
    news_summary,
    page_limit,
    safe_source_url,
    sort_time,
)
from app.features.pulse.news_refs import resolve_news_row
from app.features.pulse.news_service import NewsService
from app.models.deal_feed import FeedPost
from app.models.pulse import CompanyNewsItem
from tests.features.deal_feed.test_multi_tenant_posts import _auth, _drop, _FakeRepo, _service

NOW = datetime(2026, 10, 6, 12, 0, tzinfo=timezone.utc)
MIGRATION = Path(__file__).resolve().parents[3] / "migrations" / "flock_market_news.sql"


# --- which news a company gets -------------------------------------------------------------


def test_software_and_unknown_industries_still_get_market_news():
    assert industry_config_key("B2B SaaS") == "software"
    assert industry_config_key("AI sales enablement") == "software"
    assert industry_config_key("Automotive retail") == "automotive"
    assert industry_config_key("Plumbing") is None
    assert source_config("Plumbing")["keywords"] == ["Plumbing industry", "Plumbing market"]
    assert source_config("") is None
    assert source_config("   ") is None
    urls = [url for _keyword, url in rss_urls("B2B SaaS")]
    assert all(url.startswith("https://news.google.com/rss/search?q=") for url in urls)
    assert any("learning+management+system" in url for url in urls)


def test_a_kia_dealership_searches_the_maker_its_rivals_and_itself():
    queries = company_news_queries(
        org_name="Kia of Austin",
        brand="Kia",
        city="Austin",
        company_name=None,
        competitors=[{"name": "Toyota"}, "Honda", {"name": "toyota"}, {"name": "Kia"}, {"foo": 1}],
    )
    assert [(q.lens, q.subject, q.query) for q in queries] == [
        ("brand", "Kia", '"Kia"'),
        ("competitor", "Toyota", '"Toyota"'),
        ("competitor", "Honda", '"Honda"'),
        ("local", "Kia of Austin", '"Kia of Austin" Austin'),
    ]


def test_a_company_that_is_its_own_brand_gets_no_store_search():
    queries = company_news_queries(
        org_name="SalesNest",
        brand=None,
        city=None,
        company_name="SalesNest",
        competitors=["Gong", "Outreach", "Salesloft", "Highspot"],
    )
    assert [q.lens for q in queries] == ["brand", "competitor", "competitor", "competitor"]
    assert [q.subject for q in queries][1:] == ["Gong", "Outreach", "Salesloft"]


def test_research_prose_in_company_information_yields_only_names():
    raw = [
        "Because the conversational AI sales training market has matured rapidly into 2026, SalesNest faces",
        "Based on market analysis, here are the top competitors you are up against:",
        "The Pure-Play AI Roleplay Platforms (Direct Competitors)",
        "Second Nature AI: One of the most established tools in this space",
        "Hyperbound: A very strong mid-market competitor.",
        "basic free version of a competitor",
        "1. **Gong**: call intelligence",
        {"name": "Samsara", "positioning": "Fleet"},
    ]
    assert competitor_names(raw) == ["Second Nature AI", "Hyperbound", "Gong", "Samsara"]


def test_an_article_must_name_who_the_lens_is_about():
    assert names_subject("Geotab", "Geotab launches Fleet Card - Reuters", "")
    assert (
        names_subject("Quantified AI", "Meta signs AI accord", "Quantified AI was not mentioned")
        is True
    )
    assert not names_subject(
        "Quantified AI", "Meta Platforms signed a White House AI safety accord", ""
    )
    assert not names_subject("Kia", "Kiaora festival opens", "")
    assert not names_subject("", "anything", "")


def test_quotes_in_names_cannot_break_out_of_the_search():
    queries = company_news_queries(
        org_name='Kia" OR "anything', brand=None, city=None, company_name=None, competitors=[]
    )
    assert queries[0].query == '"Kia OR anything"'


def test_headlines_and_summaries_read_cleanly():
    assert (
        clean_headline("Kia recalls 2026 Sorento - Reuters", "Reuters")
        == "Kia recalls 2026 Sorento"
    )
    assert clean_headline("<b>Kia</b> news", None) == "Kia news"
    assert (
        news_summary("Kia recalls 2026 Sorento for a fuel pump", "Kia recalls 2026 Sorento") == ""
    )
    assert (
        news_summary("Owners will be notified in November.", "Kia recalls")
        == "Owners will be notified in November."
    )
    assert safe_source_url("javascript:alert(1)") is None
    assert safe_source_url(" https://example.com/a ") == "https://example.com/a"


def test_a_future_publish_date_does_not_jump_the_queue():
    later = NOW + timedelta(days=3)
    assert sort_time(later, NOW, NOW) == NOW
    assert sort_time(None, NOW - timedelta(hours=1), NOW) == NOW - timedelta(hours=1)
    assert sort_time(datetime(2026, 10, 1), None, NOW).tzinfo is not None
    assert page_limit(None) == 10
    assert page_limit(500) == 30
    assert page_limit(0) == 1


# --- paging across sources -----------------------------------------------------------------


def _row(kind: str, minutes_ago: int, lens: str = "industry") -> NewsRow:
    return NewsRow(
        kind=kind,
        id=uuid4(),
        lens=lens,
        subject="Automotive",
        headline=f"{kind} {minutes_ago}",
        summary="",
        category_label=None,
        source_name="Reuters" if kind != "store" else None,
        source_url="https://example.com" if kind != "store" else None,
        at=NOW - timedelta(minutes=minutes_ago),
    )


def test_merged_pages_are_exact_and_newest_first():
    market = [_row("market", m) for m in (1, 4, 9)]
    store = [_row("store", m, "store") for m in (2, 3)]
    rows, more = merge_pages([market, store], 4)
    assert [r.headline for r in rows] == ["market 1", "store 2", "store 3", "market 4"]
    assert more is True
    rows, more = merge_pages([market[:1], []], 4)
    assert len(rows) == 1 and more is False


def test_a_shared_card_keeps_what_the_item_said():
    row = _row("market", 5)
    card = news_card(row)
    assert card["kind"] == "market" and card["id"] == str(row.id)
    assert card["lens_label"] == "Industry"
    assert card["at"] == row.at.isoformat()


# --- scope ---------------------------------------------------------------------------------


class _NewsRepo:
    """Answers like Postgres would for a fixed set of rows. Every read is filtered by the ids passed in."""

    def __init__(self):
        self.profiles: dict[UUID, dict] = {}
        self.market: list = []
        self.company: list = []
        self.store: list = []
        self.counts: dict[UUID, int] = {}

    def company_profile(self, org_id):
        return self.profiles.get(
            org_id,
            {
                "org_name": "",
                "brand": None,
                "city": None,
                "company_name": None,
                "competitors": [],
                "industry": "",
            },
        )

    def _after(self, at, row_id, cursor):
        return cursor is None or (at, row_id) < cursor

    def market_rows(self, industry, cursor, limit):
        rows = [
            r
            for r in self.market
            if r.industry == industry and self._after(r.published_at, r.id, cursor)
        ]
        return sorted(rows, key=lambda r: (r.published_at, r.id), reverse=True)[:limit]

    def company_rows(self, org_ids, lenses, cursor, limit):
        rows = [
            r
            for r in self.company
            if r.organization_id in org_ids
            and r.lens in lenses
            and self._after(r.sort_at, r.id, cursor)
        ]
        return sorted(rows, key=lambda r: (r.sort_at, r.id), reverse=True)[:limit]

    def store_rows(self, dealership_ids, since, cursor, limit):
        rows = [
            r
            for r in self.store
            if r.dealership_id in dealership_ids
            and r.computed_at >= since
            and self._after(r.computed_at, r.id, cursor)
        ]
        return sorted(rows, key=lambda r: (r.computed_at, r.id), reverse=True)[:limit]

    def market_item(self, item_id, industry):
        return next(
            (r for r in self.market if r.id == item_id and industry and r.industry == industry),
            None,
        )

    def company_item(self, item_id, org_ids):
        return next(
            (r for r in self.company if r.id == item_id and r.organization_id in org_ids), None
        )

    def store_item(self, item_id, dealership_ids):
        return next(
            (r for r in self.store if r.id == item_id and r.dealership_id in dealership_ids), None
        )

    def newest_market_at(self, _industry):
        return NOW

    def newest_company_at(self, _org_id):
        return NOW

    def drop_counts(self, _column, ids, _dealers):
        return {i: self.counts[i] for i in ids if i in self.counts}


def _profile(industry: str, name: str = "Kia of Austin") -> dict:
    return {
        "org_name": name,
        "brand": "Kia",
        "city": "Austin",
        "company_name": None,
        "competitors": [],
        "industry": industry,
    }


def _market(industry: str, minutes_ago: int):
    return SimpleNamespace(
        id=uuid4(),
        industry=industry,
        headline=f"{industry} {minutes_ago}",
        summary="",
        category="market",
        source_name="Reuters",
        source_url="https://example.com/m",
        published_at=NOW - timedelta(minutes=minutes_ago),
        retrieved_at=NOW,
    )


def _company(org_id: UUID, lens: str, minutes_ago: int):
    return SimpleNamespace(
        id=uuid4(),
        organization_id=org_id,
        lens=lens,
        subject="Kia",
        headline=f"{lens} {minutes_ago}",
        summary="",
        source_name="AP",
        source_url="https://example.com/c",
        sort_at=NOW - timedelta(minutes=minutes_ago),
    )


def _store(dealer: UUID, minutes_ago: int):
    # Match production: store_rows keeps items within STORE_HISTORY_DAYS of real now.
    computed = datetime.now(timezone.utc) - timedelta(minutes=minutes_ago)
    return SimpleNamespace(
        id=uuid4(),
        dealership_id=dealer,
        headline=f"store {minutes_ago}",
        summary="Objections up",
        category="objections",
        computed_at=computed,
    )


def _news(repo: _NewsRepo, readable: list[UUID], kicks: list | None = None) -> NewsService:
    service = NewsService(
        db=None, kick=lambda key, _job: (kicks if kicks is not None else []).append(key)
    )
    service.repo = repo
    service._readable = lambda _auth: list(readable)
    return service


def test_every_page_of_every_lens_is_scoped_to_the_viewers_dealers():
    mine, other = uuid4(), uuid4()
    repo = _NewsRepo()
    repo.profiles[mine] = _profile("Automotive retail")
    repo.profiles[other] = _profile("B2B SaaS", "SalesNest")
    repo.market = [_market("Automotive retail", m) for m in (1, 3, 5)] + [_market("B2B SaaS", 2)]
    repo.company = [
        _company(mine, "brand", 4),
        _company(other, "brand", 2),
        _company(mine, "local", 6),
    ]
    repo.store = [_store(mine, 7), _store(other, 1)]
    service = _news(repo, [mine])

    seen: list[str] = []
    cursor = None
    while True:
        page = service.page(None, "all", cursor, 2)
        seen.extend(item.headline for item in page.items)
        if not page.next_cursor:
            break
        cursor = page.next_cursor
    assert seen[:4] == [
        "Automotive retail 1",
        "Automotive retail 3",
        "brand 4",
        "Automotive retail 5",
    ]
    assert set(seen) == {
        "Automotive retail 1",
        "Automotive retail 3",
        "Automotive retail 5",
        "brand 4",
        "local 6",
        "store 7",
    }
    assert len(seen) == len(set(seen))


def test_each_lens_shows_only_its_sources():
    mine = uuid4()
    repo = _NewsRepo()
    repo.profiles[mine] = _profile("Automotive retail")
    repo.market = [_market("Automotive retail", 1)]
    repo.company = [
        _company(mine, "brand", 2),
        _company(mine, "competitor", 3),
        _company(mine, "local", 4),
    ]
    repo.store = [_store(mine, 5)]
    service = _news(repo, [mine])
    lenses = {
        lens: [i.lens for i in service.page(None, lens, None, 10).items]
        for lens in ("industry", "company", "store")
    }
    assert lenses == {
        "industry": ["industry"],
        "company": ["brand", "competitor"],
        "store": ["local", "store"],
    }


def test_no_dealer_means_no_news_and_no_fetches():
    kicks: list = []
    page = _news(_NewsRepo(), [], kicks).page(None, "all", None, 10)
    assert page.items == [] and page.configured is False and kicks == []


def test_a_page_load_never_waits_on_a_fetch():
    mine = uuid4()
    repo = _NewsRepo()
    repo.profiles[mine] = _profile("Automotive retail")
    repo.newest_market_at = lambda _i: None
    repo.newest_company_at = lambda _o: None
    kicks: list = []
    _news(repo, [mine], kicks).page(None, "all", None, 10)
    assert kicks == ["market:Automotive retail", f"company:{mine}", f"store:{mine}"]


def test_a_company_that_is_its_own_brand_shows_its_news_under_this_store():
    org = uuid4()
    repo = _NewsRepo()
    repo.profiles[org] = {
        "org_name": "SalesNest",
        "brand": None,
        "city": None,
        "company_name": "SalesNest",
        "competitors": [],
        "industry": "B2B SaaS",
    }
    repo.company = [_company(org, "brand", 1), _company(org, "competitor", 2)]
    service = _news(repo, [org])
    assert [i.lens for i in service.page(None, "store", None, 10).items] == ["brand"]
    all_lens = [i.lens for i in service.page(None, "all", None, 10).items]
    assert sorted(all_lens) == ["brand", "competitor"]


def test_a_dealership_keeps_brand_news_out_of_this_store():
    org = uuid4()
    repo = _NewsRepo()
    repo.profiles[org] = _profile("Automotive retail")
    repo.company = [_company(org, "brand", 1), _company(org, "local", 2)]
    assert [i.lens for i in _news(repo, [org]).page(None, "store", None, 10).items] == ["local"]


def test_a_refresh_that_finds_nothing_is_not_repeated_on_every_load(monkeypatch):
    import app.features.pulse.news_service as module

    started: list[str] = []

    class _Thread:
        def __init__(self, target, name, daemon):
            started.append(name)

        def start(self):
            return None

    monkeypatch.setattr(module.threading, "Thread", _Thread)
    monkeypatch.setattr(module, "_last_kick", {})
    module.background_kick("company:x", lambda _db: None)
    module._inflight.discard("company:x")
    module.background_kick("company:x", lambda _db: None)
    assert len(started) == 1


def test_industry_fetch_takes_a_few_from_every_topic(monkeypatch):
    import app.features.pulse.fetch as fetch

    class _Response:
        def __init__(self, url):
            self.text = url

        def raise_for_status(self):
            return None

    class _Client:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def get(self, url):
            return _Response(url)

    def parse(text, _source):
        return [{"url": f"{text}#{n}", "title": f"{text} story {n}"} for n in range(10)]

    monkeypatch.setattr(fetch.httpx, "Client", _Client)
    monkeypatch.setattr(fetch, "parse_rss", parse)
    found = fetch.fetch_industry_articles("B2B SaaS", limit=18, per_topic=3)
    topics = [item["topic"] for item in found]
    counts = {topic: topics.count(topic) for topic in set(topics)}
    assert len(found) == 18
    block = source_config("B2B SaaS")
    assert set(counts) == set(block["keywords"]) | {name for name, _url in block["feeds"]}
    assert max(counts.values()) <= 3


def test_every_keyword_runs_on_google_and_bing_plus_trade_feeds():
    sources = news_sources("Automotive retail")
    keywords = source_config("Automotive retail")["keywords"]
    assert {(s.topic, s.name) for s in sources if s.name in {"Google News", "Bing News"}} == {
        (k, channel) for k in keywords for channel in ("Google News", "Bing News")
    }
    assert any(
        s.url.startswith("https://www.bing.com/news/search?q=auto+loan+rates") for s in sources
    )
    assert {s.name for s in sources} >= {"CBT News", "Autoblog", "Electrek"}
    assert {s.name for s in news_sources("Plumbing")} == {"Google News", "Bing News"}
    assert all(
        "gl=US" in s.url or "cc=US" in s.url
        for s in sources
        if s.name in {"Google News", "Bing News"}
    )


def test_bing_items_keep_the_publisher_link_and_name():
    import app.features.pulse.fetch as fetch

    xml = """<?xml version="1.0"?><rss xmlns:News="https://www.bing.com/news/search?q=x&amp;format=rss">
      <channel><item><title>Car loan rates climb</title>
      <link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;url=https%3a%2f%2fwww.msn.com%2fstory&amp;c=1</link>
      <description>Rates rose.</description><pubDate>Thu, 29 Oct 2026 06:57:00 GMT</pubDate>
      <News:Source>MarketWatch on MSN</News:Source></item></channel></rss>"""
    [row] = fetch.parse_rss(xml, "Bing News")
    assert row["url"] == "https://www.msn.com/story"
    assert row["source_name"] == "MarketWatch"


def test_one_story_from_two_channels_is_kept_once_and_old_news_is_dropped():
    import app.features.pulse.fetch as fetch

    now = datetime(2026, 10, 29, tzinfo=timezone.utc)
    google = {
        "url": "https://g/1",
        "title": "Fed holds rates - Reuters",
        "source_name": "Reuters",
        "published_at": now,
    }
    bing = {
        "url": "https://b/1",
        "title": "Fed holds rates",
        "source_name": "Reuters",
        "published_at": now,
    }
    stale = {
        "url": "https://b/2",
        "title": "Old",
        "source_name": "X",
        "published_at": now - timedelta(days=9),
    }
    assert [a["url"] for a in fetch.dedupe_articles([google, bing])] == ["https://g/1"]
    assert fetch.is_fresh(google, now) and not fetch.is_fresh(stale, now)
    assert fetch.is_fresh({**stale, "published_at": None}, now)
    picked = fetch.interleave(
        [[google, {**google, "url": "https://g/2", "title": "Second"}], [bing, stale]], 3
    )
    assert [a["url"] for a in picked] == ["https://g/1", "https://g/2", "https://b/2"]


def test_bad_lens_and_cursor_are_rejected():
    service = _news(_NewsRepo(), [uuid4()])
    with pytest.raises(PulseError) as lens:
        service.page(None, "everything", None, 10)
    assert lens.value.status_code == 400
    with pytest.raises(PulseError) as cursor:
        service.page(None, "all", "not-a-cursor", 10)
    assert cursor.value.status_code == 400


def test_items_outside_the_viewers_floors_are_404():
    mine, other = uuid4(), uuid4()
    repo = _NewsRepo()
    repo.profiles[mine] = _profile("Automotive retail")
    repo.profiles[other] = _profile("B2B SaaS")
    saas = _market("B2B SaaS", 1)
    foreign_company = _company(other, "brand", 1)
    foreign_store = _store(other, 1)
    own = _market("Automotive retail", 1)
    repo.market = [saas, own]
    repo.company = [foreign_company]
    repo.store = [foreign_store]
    repo.counts[own.id] = 2
    service = _news(repo, [mine])
    for kind, item_id in (
        ("market", saas.id),
        ("company", foreign_company.id),
        ("store", foreign_store.id),
        ("bogus", own.id),
    ):
        with pytest.raises(PulseError) as exc:
            service.item(None, kind, item_id)
        assert exc.value.status_code == 404
    found = service.item(None, "market", own.id)
    assert found.drop_count == 2 and found.lens_label == "Industry"


# --- sharing -------------------------------------------------------------------------------


def _share_service(monkeypatch, tenants, news_repo):
    monkeypatch.setattr(deal_feed_service, "NewsRepository", lambda _db: news_repo)
    repo = _FakeRepo(tenants)
    return _service(repo), repo


def test_a_rep_shares_industry_news_to_their_own_dealer(monkeypatch):
    rep, dealer = uuid4(), uuid4()
    news = _NewsRepo()
    news.profiles[dealer] = _profile("Automotive retail")
    item = _market("Automotive retail", 1)
    news.market = [item]
    service, repo = _share_service(monkeypatch, {rep: [dealer]}, news)
    service.create_drop(
        _auth(rep, "salesrep"), _drop(news_ref={"kind": "market", "id": str(item.id)})
    )
    inserted = repo.inserted[-1]
    assert inserted["market_news_id"] == item.id
    assert inserted["news_card"]["headline"] == item.headline
    assert inserted["safety_status"] == "pending"
    assert "company_news_id" not in inserted and "store_pulse_id" not in inserted


def test_a_manager_shares_to_any_dealer_in_their_group_but_store_numbers_stay_home(monkeypatch):
    manager, a, b = uuid4(), uuid4(), uuid4()
    news = _NewsRepo()
    news.profiles[a] = _profile("Automotive retail")
    news.profiles[b] = _profile("Automotive retail", "Kia of Round Rock")
    brand = _company(a, "brand", 1)
    store_a = _store(a, 1)
    news.company = [brand]
    news.store = [store_a]
    service, repo = _share_service(monkeypatch, {manager: [a, b]}, news)
    auth = _auth(manager, "manager")
    service.create_drop(
        auth, _drop(dealership_id=b, news_ref={"kind": "company", "id": str(brand.id)})
    )
    assert repo.inserted[-1]["company_news_id"] == brand.id
    service.create_drop(
        auth, _drop(dealership_id=a, news_ref={"kind": "store", "id": str(store_a.id)})
    )
    assert repo.inserted[-1]["store_pulse_id"] == store_a.id
    with pytest.raises(DealFeedError) as exc:
        service.create_drop(
            auth, _drop(dealership_id=b, news_ref={"kind": "store", "id": str(store_a.id)})
        )
    assert exc.value.status_code == 404


def test_items_from_another_company_or_industry_cannot_be_shared(monkeypatch):
    rep, dealer, foreign = uuid4(), uuid4(), uuid4()
    news = _NewsRepo()
    news.profiles[dealer] = _profile("Automotive retail")
    news.profiles[foreign] = _profile("B2B SaaS")
    saas = _market("B2B SaaS", 1)
    foreign_brand = _company(foreign, "brand", 1)
    news.market = [saas]
    news.company = [foreign_brand]
    service, repo = _share_service(monkeypatch, {rep: [dealer]}, news)
    for ref in (
        {"kind": "market", "id": str(saas.id)},
        {"kind": "company", "id": str(foreign_brand.id)},
    ):
        with pytest.raises(DealFeedError) as exc:
            service.create_drop(_auth(rep, "salesrep"), _drop(news_ref=ref))
        assert exc.value.status_code == 404
    assert repo.inserted == []


def test_market_news_only_lands_on_a_dealer_in_that_industry(monkeypatch):
    owner, auto, saas_org = uuid4(), uuid4(), uuid4()
    news = _NewsRepo()
    news.profiles[auto] = _profile("Automotive retail")
    news.profiles[saas_org] = _profile("B2B SaaS", "SalesNest")
    item = _market("Automotive retail", 1)
    news.market = [item]
    service, repo = _share_service(monkeypatch, {owner: [auto, saas_org]}, news)
    with pytest.raises(DealFeedError):
        service.create_drop(
            _auth(owner, "owner"),
            _drop(dealership_id=saas_org, news_ref={"kind": "market", "id": str(item.id)}),
        )
    assert repo.inserted == []


def test_a_share_still_needs_a_note_and_a_known_kind():
    with pytest.raises(ValidationError):
        CreateDropBody(
            raw_text="  ", drop_type="lesson", news_ref={"kind": "market", "id": str(uuid4())}
        )
    with pytest.raises(ValidationError):
        NewsRefIn(kind="tweet", id=uuid4())


def test_drops_about_an_item_use_the_same_dealer_scope(monkeypatch):
    rep, dealer = uuid4(), uuid4()
    repo = _FakeRepo({rep: [dealer]})
    captured: dict = {}

    def list_posts(**kwargs):
        captured.update(kwargs)
        return []

    repo.list_posts = list_posts
    repo.followee_ids = lambda _u: []
    service = _service(repo)
    service._dealers = lambda _scope: []
    item = uuid4()
    service.list_drops(
        _auth(rep, "salesrep"),
        cursor=None,
        limit=10,
        author_id=None,
        view="floor",
        news_ref=NewsRefIn(kind="company", id=item),
    )
    assert captured["dealership_ids"] == (dealer,)
    assert captured["news_ref"] == ("company_news_id", item)


def test_drop_out_carries_the_snapshot_and_ignores_a_broken_one():
    assert "news" in DropOut.model_fields
    good = news_card(_row("market", 1))
    assert deal_feed_service._news_out(good).headline == "market 1"
    assert deal_feed_service._news_out({"kind": "market"}) is None
    assert deal_feed_service._news_out(None) is None


# --- schema --------------------------------------------------------------------------------


def test_a_drop_points_at_one_item_at_most_and_items_are_unique_per_company():
    checks = {c.name for c in FeedPost.__table__.constraints if c.name}
    assert {"posts_one_news_ref", "posts_news_card_with_ref"} <= checks
    for column in ("market_news_id", "company_news_id", "store_pulse_id"):
        fk = next(iter(FeedPost.__table__.c[column].foreign_keys))
        assert fk.ondelete == "SET NULL"
    indexes = {i.name: i for i in CompanyNewsItem.__table__.indexes}
    assert indexes["ux_company_news_org_url"].unique is True
    assert CompanyNewsItem.__table__.c.source_url.nullable is False
    sql = MIGRATION.read_text()
    assert "num_nonnulls" in sql and "ROLLBACK" in sql.upper()


def test_company_news_inserts_are_idempotent():
    from app.features.pulse.repository import NewsRepository

    source = inspect.getsource(NewsRepository.add_company_news)
    assert "on_conflict_do_nothing" in source and '"organization_id", "source_url"' in source


def test_routes_take_scope_from_the_session():
    from app.features.pulse import routes

    for fn in (routes.news_page, routes.news_item):
        params = set(inspect.signature(fn).parameters)
        assert not params & {"industry", "dealership_id", "organization_id", "org_id"}
