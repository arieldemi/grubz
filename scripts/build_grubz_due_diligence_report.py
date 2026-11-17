from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    BaseDocTemplate, Frame, Image, KeepTogether, PageBreak, PageTemplate,
    Paragraph, Spacer, Table, TableStyle
)


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output" / "pdf" / "GRUBZ_Project_Information_Report_November_2026.pdf"
LOGO = ROOT / "public" / "images" / "grubz-icon.png"

NAVY = colors.HexColor("#153A52")
BLUE = colors.HexColor("#4E83C4")
ORANGE = colors.HexColor("#E96F2D")
BROWN = colors.HexColor("#71391D")
GREEN = colors.HexColor("#356C4B")
CREAM = colors.HexColor("#FBF7F0")
PALE_BLUE = colors.HexColor("#EEF5FB")
PALE_ORANGE = colors.HexColor("#FFF1E8")
PALE_GREEN = colors.HexColor("#EDF7F0")
PALE_GRAY = colors.HexColor("#F3F4F6")
MID_GRAY = colors.HexColor("#667085")
LIGHT_LINE = colors.HexColor("#D9E1E7")
INK = colors.HexColor("#253240")
RED = colors.HexColor("#A43C34")


styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="ReportTitle", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=27, leading=31, textColor=colors.white, spaceAfter=8))
styles.add(ParagraphStyle(name="Subtitle", parent=styles["Normal"], fontName="Helvetica", fontSize=12, leading=17, textColor=colors.white))
styles.add(ParagraphStyle(name="Eyebrow", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=8, leading=10, textColor=BLUE, tracking=1.2, spaceAfter=6))
styles.add(ParagraphStyle(name="H1x", parent=styles["Heading1"], fontName="Helvetica-Bold", fontSize=20, leading=24, textColor=NAVY, spaceBefore=4, spaceAfter=10))
styles.add(ParagraphStyle(name="H2x", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=14, leading=18, textColor=NAVY, spaceBefore=12, spaceAfter=6))
styles.add(ParagraphStyle(name="H3x", parent=styles["Heading3"], fontName="Helvetica-Bold", fontSize=10.5, leading=14, textColor=BROWN, spaceBefore=7, spaceAfter=3))
styles.add(ParagraphStyle(name="Bodyx", parent=styles["BodyText"], fontName="Helvetica", fontSize=9.2, leading=13.3, textColor=INK, spaceAfter=5))
styles.add(ParagraphStyle(name="Smallx", parent=styles["BodyText"], fontName="Helvetica", fontSize=7.7, leading=10.5, textColor=MID_GRAY, spaceAfter=3))
styles.add(ParagraphStyle(name="Bulletx", parent=styles["BodyText"], fontName="Helvetica", fontSize=9, leading=12.7, textColor=INK, leftIndent=12, firstLineIndent=-7, bulletIndent=0, spaceAfter=3))
styles.add(ParagraphStyle(name="TableHead", parent=styles["BodyText"], fontName="Helvetica-Bold", fontSize=7.4, leading=9.4, textColor=colors.white))
styles.add(ParagraphStyle(name="TableCell", parent=styles["BodyText"], fontName="Helvetica", fontSize=7.2, leading=9.5, textColor=INK))
styles.add(ParagraphStyle(name="TableCellBold", parent=styles["TableCell"], fontName="Helvetica-Bold", textColor=NAVY))
styles.add(ParagraphStyle(name="Callout", parent=styles["BodyText"], fontName="Helvetica-Bold", fontSize=9.4, leading=13.5, textColor=NAVY))
styles.add(ParagraphStyle(name="Status", parent=styles["BodyText"], fontName="Helvetica-Bold", fontSize=7.2, leading=9, alignment=TA_CENTER))
styles.add(ParagraphStyle(name="CoverMeta", parent=styles["BodyText"], fontName="Helvetica", fontSize=9, leading=13, textColor=colors.white))


def P(text, style="Bodyx"):
    return Paragraph(text, styles[style])


def bullet(text):
    return Paragraph("- " + text, styles["Bulletx"])


STATUS_COLORS = {
    "CONFIRMED": (PALE_GREEN, GREEN),
    "ESTIMATE": (PALE_ORANGE, BROWN),
    "PLANNED": (PALE_BLUE, BLUE),
    "UNKNOWN": (PALE_GRAY, MID_GRAY),
}


def status(label):
    bg, fg = STATUS_COLORS[label]
    t = Table([[Paragraph(label, ParagraphStyle(name=f"status-{label}", parent=styles["Status"], textColor=fg))]], colWidths=[27*mm], rowHeights=[6.5*mm])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), bg),
        ("BOX", (0, 0), (-1, -1), 0.5, fg),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 3),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3),
    ]))
    return t


def status_block(label, title, body):
    return KeepTogether([
        Table([[status(label), P(title, "H3x")]], colWidths=[31*mm, 138*mm], style=[
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
            ("TOPPADDING", (0, 0), (-1, -1), 1),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
        ]),
        P(body),
    ])


def callout(title, body, color=ORANGE):
    data = [[P(title, "Callout")], [P(body, "Bodyx")]]
    t = Table(data, colWidths=[169*mm])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.white),
        ("LINEBEFORE", (0, 0), (0, -1), 4, color),
        ("BOX", (0, 0), (-1, -1), 0.5, LIGHT_LINE),
        ("LEFTPADDING", (0, 0), (-1, -1), 10),
        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (0, 0), 8),
        ("BOTTOMPADDING", (0, -1), (-1, -1), 8),
    ]))
    return t


def data_table(headers, rows, widths, repeat=1):
    data = [[P(h, "TableHead") for h in headers]]
    for row in rows:
        data.append([P(str(c), "TableCellBold" if i == 0 else "TableCell") for i, c in enumerate(row)])
    t = Table(data, colWidths=widths, repeatRows=repeat, hAlign="LEFT")
    style = [
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("GRID", (0, 0), (-1, -1), 0.35, LIGHT_LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]
    for i in range(1, len(data)):
        if i % 2 == 0:
            style.append(("BACKGROUND", (0, i), (-1, i), colors.HexColor("#F8FAFB")))
    t.setStyle(TableStyle(style))
    return t


def first_page(canvas, doc):
    w, h = A4
    canvas.saveState()
    canvas.setFillColor(NAVY)
    canvas.rect(0, 0, w, h, fill=1, stroke=0)
    canvas.setFillColor(ORANGE)
    canvas.circle(w-25*mm, h-28*mm, 31*mm, fill=1, stroke=0)
    canvas.setFillColor(BLUE)
    canvas.circle(w-5*mm, 22*mm, 44*mm, fill=1, stroke=0)
    canvas.setFillColor(colors.Color(1, 1, 1, alpha=0.12))
    canvas.circle(20*mm, 12*mm, 48*mm, fill=1, stroke=0)
    canvas.restoreState()


def later_page(canvas, doc):
    w, h = A4
    canvas.saveState()
    canvas.setFillColor(NAVY)
    canvas.rect(0, h-15*mm, w, 15*mm, fill=1, stroke=0)
    if LOGO.exists():
        canvas.drawImage(str(LOGO), 17*mm, h-12.5*mm, width=9*mm, height=9*mm, preserveAspectRatio=True, mask="auto")
    canvas.setFillColor(colors.white)
    canvas.setFont("Helvetica-Bold", 8)
    canvas.drawString(30*mm, h-9.8*mm, "GRUBZ | PROJECT INFORMATION REPORT")
    canvas.setStrokeColor(LIGHT_LINE)
    canvas.line(20*mm, 14*mm, w-20*mm, 14*mm)
    canvas.setFillColor(MID_GRAY)
    canvas.setFont("Helvetica", 7.5)
    canvas.drawString(20*mm, 9*mm, "Internal working document - Review before sharing")
    canvas.drawRightString(w-20*mm, 9*mm, f"{doc.page - 1}")
    canvas.restoreState()


def build_story():
    s = []
    # Cover
    if LOGO.exists():
        s.append(Image(str(LOGO), width=30*mm, height=30*mm))
    s.append(Spacer(1, 25*mm))
    s.append(P("GRUBZ", "Eyebrow"))
    s.append(P("Project Information<br/>and Funding Readiness Report", "ReportTitle"))
    s.append(Spacer(1, 5*mm))
    s.append(P("Evidence-led company snapshot for Ariel and Smadar", "Subtitle"))
    s.append(Spacer(1, 55*mm))
    s.append(P("Prepared by Ariel's AI assistant", "CoverMeta"))
    s.append(P("4 November 2026 | Thessaloniki, Greece", "CoverMeta"))
    s.append(Spacer(1, 8*mm))
    s.append(P("INTERNAL WORKING DOCUMENT - REVIEW BEFORE SHARING", "CoverMeta"))
    s.append(PageBreak())

    # Executive summary
    s.append(P("A. EXECUTIVE SUMMARY", "Eyebrow"))
    s.append(P("Where GRUBZ stands today", "H1x"))
    s.append(callout("Assessment at a glance", "GRUBZ has a live product, a sophisticated commerce and operations platform, and a clear Greek-made BSF proposition. It does not yet have a fundraising-ready evidence pack because the legal, traction, financial, team, customer, and funding facts are incomplete or unverified.", GREEN))
    s.append(Spacer(1, 5*mm))
    summary = [
        ("Live offer", "Happy Chicken dried BSF larvae and TerraGrub BSF frass are publicly offered through a bilingual website."),
        ("Operational depth", "Checkout, customer accounts, Stripe, BOX NOW, ACS, feedback, newsletters, analytics, collaboration tracking, expenses, fulfilment, and production administration are implemented."),
        ("Evidence gap", "No verified order, revenue, customer, retention, cash, burn, runway, production actual, or signed-partnership dataset was available."),
        ("Model risk", "The planning workbook contains placeholder inputs and conflicting profitability signals. It must not be presented as actual performance."),
        ("Fundraising state", "The immediate priority is an approved fact base, not investor outreach."),
    ]
    s.append(data_table(["Area", "Current assessment"], summary, [38*mm, 131*mm]))
    s.append(Spacer(1, 6*mm))
    s.append(P("What is confirmed", "H2x"))
    for x in [
        "GRUBZ is based in Thessaloniki and currently presents itself as made in Greece.",
        "The public product offer is live and focused on poultry nutrition plus circular soil use.",
        "The repository shows active development through 3-4 November 2026.",
        "Greece is the current operating market reflected in the customer journey.",
    ]: s.append(bullet(x))
    s.append(P("What remains unknown", "H2x"))
    for x in [
        "Legal entity, ownership, cap table, registrations, licences, and regulatory status.",
        "Actual sales, orders, customers, repeat purchases, revenue, margins, cash, burn, and runway.",
        "Approved team roles, 12-month plan, funding target, use of funds, and investor pipeline.",
    ]: s.append(bullet(x))
    s.append(PageBreak())

    # Section 1
    s.append(P("B. DETAILED ANSWERS", "Eyebrow"))
    s.append(P("1. Company and vision", "H1x"))
    s.append(status_block("CONFIRMED", "Current company description", "GRUBZ sells Greek-made Black Soldier Fly products. Happy Chicken is dried BSF larvae used as a supplementary animal treat. TerraGrub is BSF frass used as a circular soil amendment. The proposition combines animal nutrition and enrichment with value creation from a production co-product."))
    s.append(status_block("UNKNOWN", "Long-term vision and 12-month goals", "No approved vision statement or 12-month company plan was found. The software suggests ambitions around production scale, reliable fulfilment, sales growth, collaboration channels, and validated economics, but these are not approved strategy."))
    s.append(status_block("CONFIRMED", "Location and operating market", "Thessaloniki, Greece is shown publicly. The current commerce and delivery experience is designed for Greece."))
    s.append(status_block("UNKNOWN", "Legal and company status", "Legal entity name, registration number, ownership, incorporation date, licences, and regulatory status were not available. Ariel, Smadar, the accountant, and legal counsel should confirm them."))
    s.append(P("2. Product and current progress", "H1x"))
    s.append(status_block("CONFIRMED", "Product maturity", "GRUBZ is beyond an idea or prototype. The public digital product is live, with a bilingual storefront, customer accounts, catalogue, cart, Stripe checkout, coupons, courier integrations, order management, feedback, newsletters, analytics, marketing, and production-related administration."))
    s.append(P("Main customer journey", "H2x"))
    for x in [
        "Discover Happy Chicken or TerraGrub and review product guidance.",
        "Calculate a suggested quantity, add products to the cart, and sign in or register.",
        "Select BOX NOW, ACS courier, or ACS point delivery; apply a coupon; then pay or use a supported cash-on-delivery flow.",
        "Receive order or production-status communications and optionally provide feedback or subscribe to marketing.",
    ]: s.append(bullet(x))
    s.append(status_block("UNKNOWN", "User testing and roadmap", "Feedback and collaboration systems exist, but no exported interviews, survey results, testimonials, sample sizes, pilot report, approved roadmap, or backlog was available."))
    s.append(callout("Product claim conflict", "The public homepage includes a 'Complete Nutrition' heading, while the same site says dried BSF larvae are a supplementary treat and not complete feed. This wording should be corrected and reviewed by a feed-regulatory expert before fundraising or wider promotion.", RED))
    s.append(PageBreak())

    # Section 3 and 4
    s.append(P("3. Customers, market, and competition", "H1x"))
    s.append(status_block("CONFIRMED", "Customer groups", "Current groups include backyard chicken keepers, reptile owners, bird owners, aquarium and pond-fish keepers, pet shops and retailers, and gardeners or growers using TerraGrub. The current homepage gives greatest prominence to chickens and soil use."))
    s.append(status_block("UNKNOWN", "Demand evidence", "No customer interviews, demand study, signed partnership, letter of intent, retailer agreement, or quantified pilot result was available. Commerce and feedback infrastructure are not proof of demand."))
    s.append(status_block("UNKNOWN", "Competition", "No approved competitor analysis was found. Research should cover imported BSF or mealworm products, live feeder insects, conventional poultry supplements, other Greek and EU insect-protein brands, and competing soil amendments."))
    s.append(status_block("PLANNED", "Differentiation", "Current positioning emphasizes Greek production, local traceability, two outputs from a circular production process, convenience compared with live feeders, species-specific guidance, calculators, direct e-commerce, and local delivery. These claims have not been independently validated as defensible advantages."))
    s.append(P("4. Business model and numbers", "H1x"))
    s.append(status_block("CONFIRMED", "Revenue model", "The visible model is direct product sales of packaged dried BSF larvae, frass, and bundles. Retail or wholesale is suggested in brand materials but not evidenced by agreements."))
    finance_rows = [
        ("Sellable dried larvae", "176 kg / period", "Model result"),
        ("Total revenue", "EUR 1,374 / period", "Model result"),
        ("Contribution margin", "62.6%", "Model result"),
        ("EBITDA", "EUR 160 / period", "Model result"),
        ("Net profit", "Approx. EUR 8 / period", "Model result"),
        ("Full cost", "EUR 7.75 / larvae kg", "Model result"),
        ("Break-even volume", "Approx. 171 kg", "Model result"),
        ("Break-even utilization", "Approx. 77.9%", "Model result"),
    ]
    s.append(P("Working-model outputs - not actual results", "H2x"))
    s.append(data_table(["Metric", "Value", "Status"], finance_rows, [62*mm, 52*mm, 55*mm]))
    s.append(Spacer(1, 5*mm))
    s.append(callout("Sensitive placeholder information", "The workbook explicitly says its defaults and planning assumptions must be replaced with actuals. These figures are not approved for external sharing.", ORANGE))
    s.append(PageBreak())

    # Financial conflict and funding
    s.append(P("4. Business model and numbers - continued", "H1x"))
    s.append(P("Definitions", "H2x"))
    definitions = [
        ("Revenue per order", "Net sales divided by orders."),
        ("Direct costs", "Costs that change with production or orders."),
        ("Contribution margin", "Revenue less variable costs, divided by revenue."),
        ("CAC", "Customer acquisition spending divided by new customers acquired."),
        ("Retention", "Share of customers purchasing again in a defined period."),
    ]
    s.append(data_table(["Metric", "Definition"], definitions, [46*mm, 123*mm]))
    s.append(Spacer(1, 5*mm))
    s.append(callout("Material financial conflict", "The same workbook shows negative product-level contribution for every entered catalogue item while the blended production model shows positive contribution. Examples: Happy Chicken 3 kg approximately -EUR 10.81 per unit; TerraGrub 3 kg approximately -EUR 17.10 per unit. VAT, price, packaging, logistics, cost allocation, and product weights must be reconciled before the model is used.", RED))
    s.append(P("Key uncertain assumptions", "H2x"))
    for x in [
        "Actual larvae and frass yields and capacity utilization.",
        "Realized price net of VAT, discounts, and refunds.",
        "Product-specific packaging, logistics, labour, facility, and loss costs.",
        "Cost allocation between larvae and frass.",
        "CAC, repeat purchase rate, spoilage, and production loss.",
        "The definition and duration of the model's operating period.",
    ]: s.append(bullet(x))
    s.append(status_block("UNKNOWN", "Traction, cash, burn, and runway", "No verified customers, orders, revenue, repeat rate, growth, pilots, agreements, cash balance, monthly burn, or runway were available. The EUR 200,000 value in the scale-planning interface is a default input, not an approved funding target or available cash."))
    s.append(P("5. Funding needs and use of funds", "H1x"))
    s.append(status_block("UNKNOWN", "Funding target and period", "No approved amount, currency, fundraising period, or round structure was found."))
    s.append(status_block("ESTIMATE", "Potential use of funds", "The planning tool models breeding units, dryers and installation, sifting equipment, production labour, operating reserves, fixed overhead, feedstock working capital, and contingency."))
    s.append(status_block("UNKNOWN", "Prior funding", "No evidence of prior investment, grants, debt, funding commitments, or restrictions was available."))
    s.append(PageBreak())

    # Team and outreach
    s.append(P("6. Team, ownership, and decisions", "H1x"))
    s.append(status_block("UNKNOWN", "Current team", "The request identifies Ariel and Smadar, but titles, ownership, employment status, decision rights, time commitments, and responsibilities are not established."))
    s.append(status_block("ESTIMATE", "Likely capability gaps", "Potential needs include feed and regulatory expertise, financial control, production biology and quality assurance, sales and retail partnerships, performance marketing, customer research, and operations capacity."))
    s.append(P("Implementation choices already visible", "H2x"))
    for x in [
        "GRUBZ brand and Greek-market positioning.",
        "Happy Chicken and TerraGrub product lines.",
        "Direct e-commerce, Stripe, BOX NOW, ACS, and bilingual Greek-English experience.",
        "Operational tooling for orders, customers, communications, marketing, expenses, analytics, and production." ]: s.append(bullet(x))
    s.append(P("Major decisions still open", "H2x"))
    for x in [
        "Legal and ownership structure; funding target; production scale.",
        "Priority customer segment and retail-versus-direct balance.",
        "Pricing and margin correction; export strategy; hiring plan." ]: s.append(bullet(x))
    s.append(P("Expert review dependencies", "H2x"))
    for x in [
        "Feed classification, labelling, claims, and production compliance.",
        "Frass or fertilizer classification and claims.",
        "VAT, accounting, privacy, marketing consent, employment, ownership, and investment documents." ]: s.append(bullet(x))
    s.append(P("7. Funding and partner outreach", "H1x"))
    s.append(status_block("UNKNOWN", "Outreach record", "No verified investor, fund, grant, accelerator, strategic-partner, meeting, deadline, objection, commitment, or follow-up record was available. The admin console contains collaboration-tracking software, but repository code is not evidence of production records."))
    s.append(PageBreak())

    # Existing docs
    s.append(P("8. Existing documents and open questions", "H1x"))
    docs = [
        ("Public website", "Updated through 3 Nov 2026", "Current offer and customer journey", "Likely current"),
        ("Brand context", "20 Jul 2026", "Positioning and audiences", "Partly current"),
        ("Unit-economics workbook", "Repo version 3 Nov 2026", "Planning economics", "Inputs unverified"),
        ("Scale-planning calculator", "Repo version 3 Nov 2026", "Capacity and funding scenarios", "Defaults unverified"),
        ("ACS production guide", "Repo version 9 Oct 2026", "Courier rollout", "Working guide"),
        ("Production-update rollout", "3 Nov 2026", "Delayed-order communications", "Working guide"),
        ("NOMA Flow note", "Current repository", "Production integration design", "Status unverified"),
        ("Marketing references", "Current repository", "Messaging and channel guidance", "Working material"),
        ("Newsletter document", "Current workspace", "Marketing content", "Limited fundraising value"),
    ]
    s.append(data_table(["Document", "Date/version", "Purpose", "Assessment"], docs, [41*mm, 37*mm, 54*mm, 37*mm]))
    s.append(Spacer(1, 5*mm))
    s.append(callout("Documents not found", "No pitch deck, approved business plan, cap table, legal pack, approved financial forecast, market study, customer-research report, production validation report, or fundraising tracker was available.", ORANGE))
    s.append(P("Top missing facts and contradictions", "H2x"))
    missing = [
        "Legal entity, owners, cap table, registrations, and licences.",
        "Actual orders, revenue, customers, repeat rate, and channel attribution.",
        "Actual product costs and resolution of negative catalogue-level contribution.",
        "Approved funding target, timeframe, use of funds, and milestones.",
        "Regulatory status of larvae and frass products and public claims.",
        "Verified production yields, capacity, losses, quality, and lead time.",
        "Customer interviews, testimonials, objections, pilots, and retailer evidence.",
        "Team roles, ownership, time commitments, and missing hires.",
        "Priority customer segment, market size, and launch geography.",
        "Competitors, defensibility, previous funding, and investor outreach history.",
    ]
    for i, x in enumerate(missing, 1): s.append(bullet(f"{i}. {x}"))
    s.append(PageBreak())

    # Sources
    s.append(P("C. SOURCE LIST", "Eyebrow"))
    s.append(P("Evidence used", "H1x"))
    sources = [
        ("GRUBZ Project Information Request", "Nov 2026", "High", "Questions, rules, and requested format"),
        ("GRUBZ public website - grubz.gr", "Checked 4 Nov 2026", "High for public position", "Not proof of sales or operations"),
        ("public/index.html", "Updated through 3 Nov 2026", "High", "Implemented public interface"),
        ("firebase.json and functions/index.js", "Updated through 3-4 Nov 2026", "High for capability", "Deployment state not fully proven"),
        ("Brand context", "20 Jul 2026", "Medium", "Internal positioning reference"),
        ("Unit-economics workbook", "Repo version 3 Nov 2026", "Low for actuals", "High for planning assumptions"),
        ("Scale-planning calculator", "Repo version 3 Nov 2026", "Low for approved funding", "High for model structure"),
        ("Courier and production guides", "Oct-Nov 2026", "Medium-high", "Intended operating procedures"),
    ]
    s.append(data_table(["Source", "Date", "Reliability", "Use/limitation"], sources, [52*mm, 34*mm, 35*mm, 48*mm]))
    s.append(Spacer(1, 7*mm))
    s.append(P("Status key", "H2x"))
    key = Table([[status("CONFIRMED"), P("Supported directly by the reviewed evidence.", "Bodyx")], [status("ESTIMATE"), P("A working calculation or professional judgment, not an actual result.", "Bodyx")], [status("PLANNED"), P("Visible intent or positioning that has not been approved as final strategy.", "Bodyx")], [status("UNKNOWN"), P("The required evidence was not available.", "Bodyx")]], colWidths=[34*mm, 135*mm])
    key.setStyle(TableStyle([("VALIGN", (0,0), (-1,-1), "MIDDLE"), ("GRID", (0,0), (-1,-1), 0.35, LIGHT_LINE), ("LEFTPADDING", (0,0), (-1,-1), 5), ("RIGHTPADDING", (0,0), (-1,-1), 5), ("TOPPADDING", (0,0), (-1,-1), 5), ("BOTTOMPADDING", (0,0), (-1,-1), 5)]))
    s.append(key)
    s.append(PageBreak())

    # Open questions and actions
    s.append(P("D. OPEN QUESTIONS", "Eyebrow"))
    s.append(P("What must be resolved", "H1x"))
    questions = [
        ("1", "Legal entity, ownership, and cap table", "Ariel, Smadar, lawyer/accountant"),
        ("1", "Actual orders, revenue, customers, and repeat rate", "Admin-console owner and accountant"),
        ("1", "Actual product costs and catalogue-margin conflict", "Production lead and accountant"),
        ("1", "Approved funding amount, period, and use", "Ariel and Smadar"),
        ("1", "Regulatory status and claims", "Feed-law/regulatory expert"),
        ("2", "Verified production yield, capacity, loss, and lead time", "Production lead"),
        ("2", "Customer feedback and demand evidence", "Sales/support owner"),
        ("2", "Team roles, commitments, and missing hires", "Ariel and Smadar"),
        ("2", "Priority segment and launch geography", "Ariel and Smadar"),
        ("3", "Competitors and defensible differentiation", "Market-research owner"),
        ("3", "Prior grants, investment, debt, or restrictions", "Ariel, Smadar, accountant"),
        ("3", "Investor and partner outreach history", "Ariel and Smadar"),
    ]
    s.append(data_table(["Priority", "Question", "Who likely knows"], questions, [20*mm, 91*mm, 58*mm]))
    s.append(Spacer(1, 8*mm))
    s.append(P("E. SUGGESTED NEXT ACTIONS", "Eyebrow"))
    s.append(P("Five actions for approval", "H1x"))
    actions = [
        ("1", "Ariel + accountant", "Create an actual financial baseline", "Export 12 months of orders, revenue, discounts, refunds, costs, cash, and expenses."),
        ("1", "Ariel + production lead", "Replace model defaults with actuals", "Record inputs, yields, labour, utilities, packaging, losses, larvae, and frass for three complete cycles."),
        ("1", "Smadar + legal/accounting", "Complete company and ownership fact sheet", "Confirm entity, owners, registrations, licences, contracts, and outstanding legal work."),
        ("2", "Ariel + Smadar", "Approve a 12-month plan and funding case", "Choose segment, milestones, funding period, and measurable use of funds."),
        ("2", "Customer-research owner", "Build demand evidence", "Interview 10-15 customers or prospects and document consented proof, objections, reorders, pilots, and retailer interest."),
    ]
    s.append(data_table(["Priority", "Suggested owner", "Action", "First step"], actions, [18*mm, 40*mm, 51*mm, 60*mm]))
    s.append(Spacer(1, 7*mm))
    s.append(callout("Approval required", "Ariel should review this report before it is shared with Smadar, investors, partners, or added to the GRUBZ Master Tracker. Nothing in the source request authorizes outreach, spending, file changes, or final business decisions.", ORANGE))
    return s


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    doc = BaseDocTemplate(
        str(OUT), pagesize=A4, rightMargin=20*mm, leftMargin=20*mm,
        topMargin=23*mm, bottomMargin=18*mm,
        title="GRUBZ Project Information and Funding Readiness Report",
        author="Ariel's AI assistant",
        subject="Internal project information and funding readiness assessment",
    )
    w, h = A4
    cover_frame = Frame(24*mm, 24*mm, w-48*mm, h-48*mm, id="cover", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    body_frame = Frame(20*mm, 18*mm, w-40*mm, h-38*mm, id="body", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    doc.addPageTemplates([
        PageTemplate(id="Cover", frames=[cover_frame], onPage=first_page, autoNextPageTemplate="Body"),
        PageTemplate(id="Body", frames=[body_frame], onPage=later_page),
    ])
    doc.build(build_story())
    print(OUT)


if __name__ == "__main__":
    main()
