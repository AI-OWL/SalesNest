"""ICP module detection and intro."""

from app.features.company_dna.icp_module import is_icp_module


def test_is_icp_module_titles():
    assert is_icp_module("Understanding Your ICP")
    assert is_icp_module("Understanding the ICP")
    assert not is_icp_module("Your Pitch")
