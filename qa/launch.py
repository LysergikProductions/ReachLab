"""Open the cab for existing Playwright probes, including pre-3.0.3 builds."""


def start_run(page, truck='7500', *, turn=True):
    # Most probes own the frame clock. Click the actual controls without
    # waiting for a browser animation frame that has deliberately been held.
    ready = "document.body.dataset.ready || !document.querySelector('#error').hidden"
    page.wait_for_function(f"document.querySelector('#quickStart[open]') || {ready}", polling=100)
    if page.locator('#quickStart[open]').count():
        page.locator(f'[data-start-truck="{truck}"]').evaluate('el => el.click()')
        if page.locator('#startLook').is_checked() != turn:
            page.locator('#startLook').evaluate('el => el.click()')
        page.locator('#startRun').evaluate('el => el.click()')
        page.wait_for_function(ready, polling=100)
    assert page.locator('#error').is_hidden(), page.locator('#error').text_content()
