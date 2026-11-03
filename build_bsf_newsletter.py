from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

OUT = "/Users/arieldemi/dev/grubz/black_soldier_fly_newsletter.docx"

INK = "171916"
AMBER = "D98928"
OLIVE = "66704A"
SAND = "F7F1E5"
MUTED = "5F625B"
PALE = "E9DFCA"

def set_cell_shading(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = tcPr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tcPr.append(shd)
    shd.set(qn("w:fill"), fill)

def set_cell_margins(cell, top=120, start=160, bottom=120, end=160):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    tcMar = tcPr.first_child_found_in("w:tcMar")
    if tcMar is None:
        tcMar = OxmlElement("w:tcMar")
        tcPr.append(tcMar)
    for m, v in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tcMar.find(qn(f"w:{m}"))
        if node is None:
            node = OxmlElement(f"w:{m}")
            tcMar.append(node)
        node.set(qn("w:w"), str(v)); node.set(qn("w:type"), "dxa")

def no_borders(table):
    tblPr = table._tbl.tblPr
    borders = tblPr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders"); tblPr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        e = OxmlElement(f"w:{edge}"); e.set(qn("w:val"), "nil"); borders.append(e)

def set_run(run, size, bold=False, color=INK, font="Aptos"):
    run.font.name = font
    run._element.rPr.rFonts.set(qn("w:eastAsia"), font)
    run.font.size = Pt(size); run.font.bold = bold
    run.font.color.rgb = RGBColor.from_string(color)

def add_rule(p, color=AMBER, size=18):
    pPr = p._p.get_or_add_pPr()
    pBdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single"); bottom.set(qn("w:sz"), str(size))
    bottom.set(qn("w:space"), "1"); bottom.set(qn("w:color"), color)
    pBdr.append(bottom); pPr.append(pBdr)

def para(cell, text, size=10.5, bold=False, color=INK, before=0, after=0, line=1.12, font="Aptos"):
    p = cell.add_paragraph() if cell.paragraphs[0].text else cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(before); p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = line
    r = p.add_run(text); set_run(r, size, bold, color, font)
    return p

doc = Document()
sec = doc.sections[0]
sec.page_width = Inches(8.5); sec.page_height = Inches(11)
sec.top_margin = Inches(.52); sec.bottom_margin = Inches(.48)
sec.left_margin = Inches(.62); sec.right_margin = Inches(.62)

# Warm paper tone.
bg = OxmlElement("w:background"); bg.set(qn("w:color"), SAND)
doc._element.insert(0, bg)
settings = doc.settings._element
display_bg = OxmlElement("w:displayBackgroundShape"); settings.append(display_bg)

styles = doc.styles
styles["Normal"].font.name = "Aptos"
styles["Normal"]._element.rPr.rFonts.set(qn("w:eastAsia"), "Aptos")
styles["Normal"].font.color.rgb = RGBColor.from_string(INK)
styles["Title"].font.name = "Aptos Display"
styles["Title"]._element.rPr.rFonts.set(qn("w:eastAsia"), "Aptos Display")
styles["Title"].font.color.rgb = RGBColor(0,0,0)

# Masthead
p = doc.add_paragraph(); p.paragraph_format.space_after = Pt(7)
r = p.add_run("FIELD NOTES   •   ISSUE 01"); set_run(r, 8.5, True, OLIVE)
r = p.add_run("                                      HERMETIA ILLUCENS"); set_run(r, 8.5, True, MUTED)
add_rule(p)

p = doc.add_paragraph(style="Title")
p.paragraph_format.space_before = Pt(11); p.paragraph_format.space_after = Pt(4)
r = p.add_run("Three extraordinary facts\nabout the black soldier fly")
set_run(r, 29, True, "000000", "Aptos Display")

p = doc.add_paragraph(); p.paragraph_format.space_after = Pt(12); p.paragraph_format.line_spacing = 1.08
r = p.add_run("A tiny insect with an outsized talent for turning yesterday’s leftovers into tomorrow’s resources.")
set_run(r, 13.2, False, MUTED, "Aptos")

intro = doc.add_table(rows=1, cols=2); intro.autofit = False; no_borders(intro)
intro.columns[0].width = Inches(5.55); intro.columns[1].width = Inches(1.55)
c = intro.cell(0,0); set_cell_margins(c, 45, 0, 60, 260)
para(c, "Meet the black soldier fly, a harmless-looking wasp mimic whose larval stage has become a serious tool in circular agriculture. Its biology solves three stubborn problems at once: organic waste, resource recovery and efficient harvesting.", 10.8, False, INK, line=1.18)
c = intro.cell(0,1); set_cell_shading(c, PALE); set_cell_margins(c, 130, 160, 100, 160); c.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
p = para(c, "THE QUICK ID", 8.2, True, OLIVE, after=4); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p = para(c, "Not a wasp\nDoes not sting\nExpert recycler", 10.2, True, INK, line=1.22); p.alignment = WD_ALIGN_PARAGRAPH.CENTER

doc.add_paragraph().paragraph_format.space_after = Pt(1)

facts = [
    ("01", "It turns scraps into useful biomass", "In the larval stage, this insect feeds on many moist organic side streams, including food-processing residues and discarded food. Its digestive system and gut microbes help break down low-quality biomass, while the larva stores part of those nutrients as protein- and lipid-rich body mass. The remaining residue can be refined as a soil amendment. In other words, one feeding cycle can recover value from material that might otherwise be lost."),
    ("02", "It practically harvests itself", "When a mature larva becomes a prepupa, its behavior flips. It stops feeding, darkens and leaves the moist food to search for a dry, protected place to pupate. Farmers turn that instinct into simple collection systems: an inclined ramp guides the migrating prepupae into a container. The insect’s own life cycle performs the final sorting step."),
    ("03", "Its gut is a miniature chemical landscape", "The larval midgut is not one uniform tube. Researchers have found distinct regions with very different chemistry, including a strongly acidic middle section. Those shifting conditions support digestion and may help suppress some microorganisms swallowed with the feed. That does not sterilize waste, but it reveals a remarkably specialized digestive machine inside an animal only a few centimeters long."),
]

for num, head, body in facts:
    t = doc.add_table(rows=1, cols=2); t.autofit = False; no_borders(t)
    t.columns[0].width = Inches(.78); t.columns[1].width = Inches(6.42)
    n = t.cell(0,0); set_cell_margins(n, 75, 0, 50, 80); n.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
    p = para(n, num, 21, True, AMBER, font="Aptos Display"); p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    c = t.cell(0,1); set_cell_margins(c, 62, 30, 58, 0)
    p = para(c, head, 14.2, True, "000000", after=3, font="Aptos Display")
    para(c, body, 9.7, False, INK, line=1.14)
    if num != "03":
        p = doc.add_paragraph(); p.paragraph_format.space_after = Pt(1); add_rule(p, PALE, 7)

p = doc.add_paragraph(); p.paragraph_format.space_before = Pt(4); p.paragraph_format.space_after = Pt(4); add_rule(p, OLIVE, 10)

p = doc.add_paragraph(); p.paragraph_format.space_after = Pt(2)
r = p.add_run("THE TAKEAWAY  "); set_run(r, 8.3, True, OLIVE)
r = p.add_run("The black soldier fly is less a pest than a compact biological factory—one whose most useful work happens before it ever has wings."); set_run(r, 9.5, True, INK)

p = doc.add_paragraph(); p.paragraph_format.space_before = Pt(6); p.paragraph_format.space_after = Pt(0); p.paragraph_format.line_spacing = 1.0
r = p.add_run("SOURCES  "); set_run(r, 7.3, True, OLIVE)
sources = [
    ("Gold et al., Waste Management 2018", "https://doi.org/10.1016/j.wasman.2017.11.046"),
    ("Bruno et al., Arthropod Structure and Development 2020", "https://doi.org/10.1016/j.asd.2020.100969"),
    ("Bonelli et al., Cell and Tissue Research 2019", "https://doi.org/10.1007/s00441-019-03025-y"),
    ("Liu et al., Sustainability 2022", "https://doi.org/10.3390/su14084565"),
]
for i, (label, url) in enumerate(sources):
    if i: 
        rr = p.add_run("   •   "); set_run(rr, 7.3, False, MUTED)
    rr = p.add_run(label); set_run(rr, 7.3, False, MUTED)
    h = OxmlElement("w:hyperlink"); rid = doc.part.relate_to(url, "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", is_external=True); h.set(qn("r:id"), rid)
    # Move the already-created run into the hyperlink element.
    p._p.remove(rr._r); h.append(rr._r); p._p.append(h)

# Footer page number.
footer = sec.footer.paragraphs[0]; footer.alignment = WD_ALIGN_PARAGRAPH.RIGHT
r = footer.add_run("FIELD NOTES   01"); set_run(r, 7.5, True, MUTED)

doc.save(OUT)
print(OUT)
