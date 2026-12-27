package server

import (
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"unicode"
)

const (
	defaultCardName  = "Wanderer"
	defaultCardTrial = "mnemorinne"
	defaultCardRealm = "Heartroot"
	cardCacheControl = "public, max-age=300"
	maxCardScore     = 9_999_999
)

type cardParams struct {
	name  string
	score int
	trial string
	realm string
}

type sigil struct {
	name  string
	short string
	color string
}

// Colors match the in-game elements table in src/data.ts.
var cardSigils = []sigil{
	{"Pyra", "Py", "#DE0000"},
	{"Aqua", "Aq", "#1C94E9"},
	{"Voltis", "Vo", "#800089"},
	{"Flora", "Fl", "#009C17"},
	{"Glacia", "Gl", "#59CFDA"},
	{"Terra", "Te", "#FFAA44"},
	{"Aero", "Ae", "#75C2AA"},
}

func cleanParam(s string, maxRunes int) string {
	var b strings.Builder
	n := 0
	for _, r := range s {
		if unicode.IsControl(r) {
			continue
		}
		if n >= maxRunes {
			break
		}
		b.WriteRune(r)
		n++
	}
	return strings.TrimSpace(b.String())
}

func parseCardScore(raw string) int {
	v, err := strconv.Atoi(strings.TrimSpace(raw))
	if err != nil || v < 0 {
		return 0
	}
	if v > maxCardScore {
		return maxCardScore
	}
	return v
}

func parseCardParams(q url.Values) cardParams {
	p := cardParams{
		name:  cleanParam(q.Get("name"), 20),
		score: parseCardScore(q.Get("score")),
		trial: cleanParam(q.Get("trial"), 40),
		realm: cleanParam(q.Get("realm"), 24),
	}
	if p.name == "" {
		p.name = defaultCardName
	}
	if p.trial == "" {
		p.trial = defaultCardTrial
	}
	if p.realm == "" {
		p.realm = defaultCardRealm
	}
	return p
}

func requestBaseURL(r *http.Request) string {
	scheme := "http"
	if r.TLS != nil {
		scheme = "https"
	}
	proto := r.Header.Get("X-Forwarded-Proto")
	if i := strings.IndexByte(proto, ','); i >= 0 {
		proto = proto[:i]
	}
	if strings.EqualFold(strings.TrimSpace(proto), "https") {
		scheme = "https"
	}
	host := strings.TrimSpace(r.Host)
	if host == "" {
		host = "localhost"
	}
	return scheme + "://" + host
}

func (s *Server) handleCardSVG(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		methodNotAllowed(w, "GET")
		return
	}
	p := parseCardParams(r.URL.Query())
	w.Header().Set("Content-Type", "image/svg+xml")
	w.Header().Set("Cache-Control", cardCacheControl)
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
	w.WriteHeader(http.StatusOK)
	_, _ = io.WriteString(w, s.renderCardSVG(p))
}

func (s *Server) handleShareResult(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		methodNotAllowed(w, "GET")
		return
	}
	p := parseCardParams(r.URL.Query())
	svg := s.renderCardSVG(p)
	base := requestBaseURL(r)
	cardQuery := url.Values{}
	cardQuery.Set("name", p.name)
	cardQuery.Set("score", strconv.Itoa(p.score))
	cardQuery.Set("trial", p.trial)
	cardQuery.Set("realm", p.realm)
	cardURL := base + "/api/v1/card.svg?" + cardQuery.Encode()
	pageURL := base + r.URL.RequestURI()

	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", cardCacheControl)
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
	w.WriteHeader(http.StatusOK)
	_, _ = io.WriteString(w, s.renderShareHTML(p, svg, cardURL, pageURL))
}

func (s *Server) renderCardSVG(p cardParams) string {
	esc := html.EscapeString
	scoreText := strconv.Itoa(p.score)
	scoreSize := 150
	switch {
	case len(scoreText) >= 7:
		scoreSize = 86
	case len(scoreText) == 6:
		scoreSize = 102
	case len(scoreText) == 5:
		scoreSize = 124
	}

	var b strings.Builder
	b.WriteString(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="`)
	b.WriteString(esc("Mnemorinne: The World We Left Behind result card for " + p.name + ": " + scoreText + " points in " + p.trial))
	b.WriteString(`">`)
	b.WriteString(`<defs>` +
		`<linearGradient id="ink" x1="0" y1="0" x2="1" y2="1">` +
		`<stop offset="0" stop-color="#04090f"/><stop offset="0.55" stop-color="#0f2233"/><stop offset="1" stop-color="#28465c"/>` +
		`</linearGradient>` +
		`<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">` +
		`<stop offset="0" stop-color="#c8ecff"/><stop offset="0.45" stop-color="#1C94E9"/><stop offset="1" stop-color="#0b4f82"/>` +
		`</linearGradient>` +
		`<radialGradient id="glow" cx="0.76" cy="0.36" r="0.6">` +
		`<stop offset="0" stop-color="#1C94E9" stop-opacity="0.2"/><stop offset="1" stop-color="#1C94E9" stop-opacity="0"/>` +
		`</radialGradient>` +
		`</defs>`)
	b.WriteString(`<rect width="1200" height="630" fill="url(#ink)"/>`)
	b.WriteString(`<rect width="1200" height="630" fill="url(#glow)"/>`)

	stars := [][3]int{
		{230, 84, 1}, {340, 196, 2}, {470, 72, 1}, {560, 150, 1}, {720, 110, 1},
		{1090, 96, 2}, {1136, 180, 1}, {1150, 470, 2}, {1050, 580, 1}, {150, 566, 2},
	}
	for _, star := range stars {
		fmt.Fprintf(&b, `<circle cx="%d" cy="%d" r="%d" fill="#ffffff" fill-opacity="0.35"/>`, star[0], star[1], star[2])
	}

	b.WriteString(`<circle cx="880" cy="318" r="248" fill="none" stroke="#1C94E9" stroke-opacity="0.07" stroke-width="2"/>` +
		`<circle cx="880" cy="318" r="196" fill="none" stroke="#1C94E9" stroke-opacity="0.05" stroke-width="1.5"/>` +
		`<circle cx="880" cy="318" r="300" fill="none" stroke="#1C94E9" stroke-opacity="0.04" stroke-width="1.5"/>`)
	b.WriteString(`<rect x="26" y="26" width="1148" height="578" rx="26" fill="none" stroke="url(#gold)" stroke-opacity="0.6" stroke-width="2"/>` +
		`<rect x="36" y="36" width="1128" height="558" rx="18" fill="none" stroke="#1C94E9" stroke-opacity="0.16" stroke-width="1"/>`)

	fmt.Fprintf(&b, `<text x="72" y="100" font-family="Noto Sans, Arial, Helvetica, sans-serif" font-size="30" fill="url(#gold)" letter-spacing="0.3">Mnemorinne: The World We Left Behind</text>`)
	b.WriteString(`<text x="72" y="136" font-family="Noto Sans, Arial, Helvetica, sans-serif" font-size="13" letter-spacing="4" fill="#a8c8de">TRIAL RESULT</text>`)

	fmt.Fprintf(&b, `<text x="68" y="336" font-family="Noto Sans, Arial, Helvetica, sans-serif" font-weight="bold" font-size="%d" fill="url(#gold)">%s</text>`, scoreSize, scoreText)
	b.WriteString(`<text x="74" y="376" font-family="Noto Sans, Arial, Helvetica, sans-serif" font-size="19" letter-spacing="6" fill="#a8c8de">POINTS</text>`)
	b.WriteString(`<line x1="72" y1="406" x2="600" y2="406" stroke="#1C94E9" stroke-opacity="0.3" stroke-width="1.5"/>`)

	fmt.Fprintf(&b, `<text x="72" y="456" font-family="Noto Sans, Arial, Helvetica, sans-serif" font-weight="bold" font-size="38" fill="#ffffff">%s</text>`, esc(p.name))
	fmt.Fprintf(&b, `<text x="72" y="496" font-family="Noto Sans, Arial, Helvetica, sans-serif" font-size="19" fill="#1C94E9">TRIAL &#183; %s</text>`, esc(p.trial))
	fmt.Fprintf(&b, `<text x="72" y="528" font-family="Noto Sans, Arial, Helvetica, sans-serif" font-size="17" fill="#c2d9ea">REALM &#183; %s</text>`, esc(p.realm))

	arc := []int{18, 8, 2, 0, 2, 8, 18}
	for i, sg := range cardSigils {
		cx := 640 + i*66
		cy := 318 + arc[i]
		fmt.Fprintf(&b,
			`<g><title>%s</title>`+
				`<circle cx="%d" cy="%d" r="27" fill="%s" fill-opacity="0.18" stroke="%s" stroke-width="2.5"/>`+
				`<circle cx="%d" cy="%d" r="21" fill="none" stroke="%s" stroke-opacity="0.4" stroke-width="1"/>`+
				`<text x="%d" y="%d" text-anchor="middle" font-family="Noto Sans, Arial, Helvetica, sans-serif" font-size="16" font-weight="bold" fill="#ffffff">%s</text></g>`,
			sg.name, cx, cy, sg.color, sg.color, cx, cy, sg.color, cx, cy+6, sg.short)
	}
	b.WriteString(`<text x="838" y="406" text-anchor="middle" font-family="Noto Sans, Arial, Helvetica, sans-serif" font-size="12" letter-spacing="4" fill="#a8c8de">SEVEN ELEMENTS</text>`)

	b.WriteString(`<line x1="72" y1="560" x2="1128" y2="560" stroke="#1C94E9" stroke-opacity="0.2" stroke-width="1"/>`)
	fmt.Fprintf(&b, `<text x="72" y="594" font-family="Noto Sans, Arial, Helvetica, sans-serif" font-size="15" fill="#a8c8de">%s</text>`, esc(s.cfg.RepoURL))
	b.WriteString(`<text x="1128" y="594" text-anchor="end" font-family="Noto Sans, Arial, Helvetica, sans-serif" font-size="13" letter-spacing="3" fill="#1C94E9" fill-opacity="0.85">PLAY FREE IN YOUR BROWSER</text>`)
	b.WriteString(`</svg>`)
	return b.String()
}

func (s *Server) renderShareHTML(p cardParams, svg, cardURL, pageURL string) string {
	esc := html.EscapeString
	title := "Mnemorinne: The World We Left Behind"
	summary := fmt.Sprintf("%s scored %d points in %s (realm: %s) on Mnemorinne: The World We Left Behind. Think you can beat it?",
		p.name, p.score, p.trial, p.realm)
	repo := s.cfg.RepoURL

	var b strings.Builder
	b.WriteString("<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n")
	b.WriteString("<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n")
	b.WriteString("<title>" + esc(title) + "</title>\n")
	b.WriteString("<meta name=\"description\" content=\"" + esc(summary) + "\">\n")
	b.WriteString("<meta property=\"og:title\" content=\"" + esc(title) + "\">\n")
	b.WriteString("<meta property=\"og:description\" content=\"" + esc(summary) + "\">\n")
	b.WriteString("<meta property=\"og:type\" content=\"website\">\n")
	b.WriteString("<meta property=\"og:url\" content=\"" + esc(pageURL) + "\">\n")
	b.WriteString("<meta property=\"og:image\" content=\"" + esc(cardURL) + "\">\n")
	b.WriteString("<meta property=\"og:image:width\" content=\"1200\">\n")
	b.WriteString("<meta property=\"og:image:height\" content=\"630\">\n")
	b.WriteString("<meta name=\"twitter:card\" content=\"summary_large_image\">\n")
	b.WriteString("<meta name=\"twitter:title\" content=\"" + esc(title) + "\">\n")
	b.WriteString("<meta name=\"twitter:description\" content=\"" + esc(summary) + "\">\n")
	b.WriteString("<meta name=\"twitter:image\" content=\"" + esc(cardURL) + "\">\n")
	b.WriteString("<style>" +
		":root{color-scheme:dark}" +
		"*{box-sizing:border-box}" +
		"body{margin:0;min-height:100vh;padding:28px 16px 48px;display:flex;flex-direction:column;align-items:center;" +
		"background:linear-gradient(180deg,#28465C 0,#09131c 68%);color:#ffffff;" +
		"font-family:'Noto Sans',Arial,Helvetica,sans-serif}" +
		"main{width:100%;max-width:960px}" +
		".card{display:block;width:100%;height:auto;border-radius:20px;border:1px solid rgba(28,148,233,.45);" +
		"box-shadow:0 24px 60px rgba(0,0,0,.55)}" +
		".summary{font-size:1.12rem;line-height:1.55;margin:24px 4px 8px;color:#e3edf5}" +
		".actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:20px}" +
		"a{display:inline-block;padding:14px 22px;border-radius:.4rem;text-decoration:none;" +
		"font-family:'Noto Sans',Arial,Helvetica,sans-serif;font-size:.92rem;letter-spacing:.02em}" +
		"a.play{background:#1C94E9;color:#fff;font-weight:bold}" +
		"a.play:hover{filter:brightness(1.08)}" +
		"a.repo{color:#1C94E9;border:1px solid rgba(28,148,233,.55);word-break:break-all}" +
		"a.repo:hover{background:rgba(28,148,233,.12)}" +
		"footer{margin-top:26px;color:#9dc0da;font-family:'Noto Sans',Arial,Helvetica,sans-serif;font-size:.78rem}" +
		"</style>\n</head>\n<body>\n<main>\n")
	b.WriteString(svg)
	b.WriteString("\n<p class=\"summary\">" + esc(summary) + "</p>\n")
	b.WriteString("<div class=\"actions\">\n")
	b.WriteString("<a class=\"play\" href=\"/\">Play Mnemorinne: The World We Left Behind</a>\n")
	b.WriteString("<a class=\"repo\" href=\"" + esc(repo) + "\" rel=\"noopener noreferrer\">" + esc(repo) + "</a>\n")
	b.WriteString("</div>\n<footer>Mnemorinne: The World We Left Behind</footer>\n</main>\n</body>\n</html>\n")
	return b.String()
}
