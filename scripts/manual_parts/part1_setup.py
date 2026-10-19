"""
SGPC Ledger Enterprise User Operations Manual - Part 1: Styles & Cover & TOC
"""
import os
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    Image, SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, HRFlowable
)
from reportlab.pdfgen import canvas

# Palette definition
PRIMARY = colors.HexColor("#0f172a")       # Slate 900
SECONDARY = colors.HexColor("#1e3a8a")     # Deep Blue
ACCENT = colors.HexColor("#d97706")        # Amber 600
ACCENT_LIGHT = colors.HexColor("#fef3c7")  # Amber 100
SUCCESS = colors.HexColor("#166534")       # Green 800
WARNING = colors.HexColor("#9a3412")       # Amber/Rust
MUTED = colors.HexColor("#475569")         # Slate 600
BG_LIGHT = colors.HexColor("#f8fafc")      # Slate 50
BORDER_LIGHT = colors.HexColor("#e2e8f0")  # Slate 200

class NumberedCanvas(canvas.Canvas):
    """
    Two-pass canvas to dynamically compute and print total page numbers: 'Page X of Y'
    along with running headers and running footers.
    """
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_header_footer(num_pages)
            super().showPage()
        super().save()

    def draw_header_footer(self, page_count):
        if self._pageNumber == 1:
            # Suppress running header/footer on cover page
            return

        self.saveState()
        self.setFont("Helvetica-Bold", 8)
        self.setFillColor(PRIMARY)

        # Running Top Header
        self.drawString(54, letter[1] - 34, "SHIROMANI GURDWARA PARBANDHAK COMMITTEE (SGPC) | SGPC LEDGER")
        self.setFont("Helvetica", 8)
        self.setFillColor(MUTED)
        self.drawRightString(letter[0] - 54, letter[1] - 34, "ENTERPRISE USER OPERATIONS MANUAL (ENGLISH EDITION)")

        self.setStrokeColor(BORDER_LIGHT)
        self.setLineWidth(0.75)
        self.line(54, letter[1] - 40, letter[0] - 54, letter[1] - 40)

        # Running Bottom Footer
        self.line(54, 44, letter[0] - 54, 44)
        self.setFont("Helvetica", 7.5)
        self.setFillColor(MUTED)
        self.drawString(54, 32, "Confidential — Directorate of Audit & Accounts, Sri Amritsar Sahib | For Authorized Institutional Personnel Only")
        page_str = f"Page {self._pageNumber} of {page_count}"
        self.setFont("Helvetica-Bold", 8)
        self.setFillColor(PRIMARY)
        self.drawRightString(letter[0] - 54, 32, page_str)
        self.restoreState()

def get_manual_styles():
    styles = getSampleStyleSheet()

    custom_styles = {
        'CoverSuper': ParagraphStyle('CoverSuper', fontName='Helvetica-Bold', fontSize=12, leading=16, textColor=ACCENT, alignment=1, spaceAfter=8),
        'CoverTitle': ParagraphStyle('CoverTitle', fontName='Helvetica-Bold', fontSize=24, leading=30, textColor=PRIMARY, alignment=1, spaceAfter=12),
        'CoverSub': ParagraphStyle('CoverSub', fontName='Helvetica', fontSize=12, leading=16, textColor=SECONDARY, alignment=1, spaceAfter=20),
        'H1': ParagraphStyle('H1', fontName='Helvetica-Bold', fontSize=14, leading=18, textColor=PRIMARY, spaceBefore=16, spaceAfter=8, keepWithNext=True),
        'H2': ParagraphStyle('H2', fontName='Helvetica-Bold', fontSize=11, leading=15, textColor=SECONDARY, spaceBefore=12, spaceAfter=6, keepWithNext=True),
        'H3': ParagraphStyle('H3', fontName='Helvetica-Bold', fontSize=9.5, leading=13, textColor=ACCENT, spaceBefore=8, spaceAfter=4, keepWithNext=True),
        'Body': ParagraphStyle('Body', fontName='Helvetica', fontSize=8.5, leading=12.5, textColor=colors.HexColor("#1e293b"), spaceAfter=5),
        'Bullet': ParagraphStyle('Bullet_SGPC', fontName='Helvetica', fontSize=8.5, leading=12.5, textColor=colors.HexColor("#1e293b"), leftIndent=14, firstLineIndent=-9, spaceAfter=3),
        'TableCell': ParagraphStyle('TableCell', fontName='Helvetica', fontSize=7.5, leading=10, textColor=colors.HexColor("#1e293b")),
        'TableCellBold': ParagraphStyle('TableCellBold', fontName='Helvetica-Bold', fontSize=7.5, leading=10, textColor=PRIMARY),
        'CalloutText': ParagraphStyle('CalloutText', fontName='Helvetica', fontSize=8, leading=11.5, textColor=PRIMARY),
        'ImgCaption': ParagraphStyle('ImgCaption', fontName='Helvetica-Oblique', fontSize=7.5, leading=10, textColor=MUTED, alignment=1),
        'TOC_H1': ParagraphStyle('TOC_H1', fontName='Helvetica-Bold', fontSize=8.5, leading=11, textColor=PRIMARY),
        'TOC_H2': ParagraphStyle('TOC_H2', fontName='Helvetica', fontSize=7.5, leading=10, textColor=SECONDARY, leftIndent=12),
        'TOC_Page': ParagraphStyle('TOC_Page', fontName='Helvetica-Bold', fontSize=8, leading=10, textColor=ACCENT, alignment=2),
    }
    for k, v in custom_styles.items():
        try:
            styles.add(v, alias=k)
        except Exception:
            try:
                styles.add(v)
            except Exception:
                styles.byName[k] = v
                styles.byAlias[k] = v
    return styles

def create_screenshot_card(img_filename, caption_text, width=470, height=235):
    ss_dir = os.path.join(os.getcwd(), 'docs', 'user-manual', 'screenshots')
    img_path = os.path.join(ss_dir, img_filename)
    elements = []
    if os.path.exists(img_path):
        elements.append(Spacer(1, 4))
        try:
            elements.append(Image(img_path, width=width, height=height))
        except Exception:
            pass
        elements.append(Spacer(1, 3))
        elements.append(Paragraph(f"<b>Application Interface Screenshot:</b> {caption_text}", ParagraphStyle('Caption', fontName='Helvetica-Oblique', fontSize=7.5, leading=10, textColor=MUTED, alignment=1)))
        elements.append(Spacer(1, 8))
    return elements

def build_callout(text, bg_color="#fef3c7", border_color="#f59e0b", styles=None):
    t_style = styles['CalloutText'] if styles else ParagraphStyle('CT', fontSize=8, leading=11)
    t = Table([[Paragraph(text, t_style)]], colWidths=[480])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor(bg_color)),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor(border_color)),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
        ('RIGHTPADDING', (0,0), (-1,-1), 10),
    ]))
    return t

def build_kv_table(rows, styles, col_widths=[140, 340]):
    data = []
    for k, v in rows:
        data.append([
            Paragraph(f"<b>{k}</b>", styles['TableCellBold']),
            Paragraph(v, styles['TableCell'])
        ])
    t = Table(data, colWidths=col_widths)
    t.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), BG_LIGHT),
        ('BOX', (0,0), (-1,-1), 1, BORDER_LIGHT),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_LIGHT),
        ('TOPPADDING', (0,0), (-1,-1), 4),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ('LEFTPADDING', (0,0), (-1,-1), 8),
        ('RIGHTPADDING', (0,0), (-1,-1), 8),
    ]))
    return t

def build_grid_table(headers, rows, styles, col_widths=None):
    header_row = [Paragraph(f"<b>{h}</b>", styles['TableCellBold']) for h in headers]
    data = [header_row]
    for row in rows:
        data_row = []
        for cell in row:
            if isinstance(cell, str):
                data_row.append(Paragraph(cell, styles['TableCell']))
            else:
                data_row.append(cell)
        data.append(data_row)
    t = Table(data, colWidths=col_widths)
    t.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#f1f5f9")),
        ('BOX', (0,0), (-1,-1), 1, BORDER_LIGHT),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_LIGHT),
        ('TOPPADDING', (0,0), (-1,-1), 3.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3.5),
        ('LEFTPADDING', (0,0), (-1,-1), 5),
        ('RIGHTPADDING', (0,0), (-1,-1), 5),
    ]))
    return t
