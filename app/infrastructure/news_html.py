from html.parser import HTMLParser

TEXT_BLOCKS = {"p", "h2", "h3", "h4", "li", "blockquote"}
DISCARDED = {
    "aside",
    "audio",
    "button",
    "figure",
    "footer",
    "form",
    "header",
    "iframe",
    "nav",
    "script",
    "style",
    "svg",
    "video",
}
AD_MARKERS = {"ad", "ads", "ad-slot", "advertisement", "publicidade"}
AD_CONTAINERS = {"div", "section", "p"}


class ArticleText(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.blocks: list[str] = []
        self.text: list[str] = []
        self.block: str | None = None
        self.ignored: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if self.ignored:
            if tag == self.ignored[-1]:
                self.ignored.append(tag)
            return
        attributes = dict(attrs)
        classes = set((attributes.get("class") or "").lower().split())
        if tag in DISCARDED or (tag in AD_CONTAINERS and classes & AD_MARKERS):
            self.ignored.append(tag)
        elif tag == "br" and self.block:
            self.text.append(" ")
        elif tag in TEXT_BLOCKS and self.block is None:
            self.block = tag

    def handle_endtag(self, tag: str) -> None:
        if self.ignored:
            if tag == self.ignored[-1]:
                self.ignored.pop()
            return
        if tag == self.block:
            text = " ".join("".join(self.text).split())
            if text:
                self.blocks.append(text)
            self.text.clear()
            self.block = None

    def handle_data(self, data: str) -> None:
        if self.block and not self.ignored:
            self.text.append(data)


def extract_article_text(fragment: str) -> str:
    parser = ArticleText()
    parser.feed(fragment)
    parser.close()
    return "\n\n".join(parser.blocks)
