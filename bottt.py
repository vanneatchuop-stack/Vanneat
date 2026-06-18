import os
from telegram import Update
from telegram.ext import (
    Application,
    CommandHandler,
    MessageHandler,
    ConversationHandler,
    ContextTypes,
    filters,
)
from reportlab.platypus import (
    SimpleDocTemplate,
    Table,
    TableStyle,
    Image,
    Paragraph,
    Spacer,
)
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.pagesizes import landscape, A4

TOKEN = "8910432583:AAGBNzGJSYPFAfIh9Tu6aKjwlyEV6vGqaag"

TITLE, PHOTO, CAPTION = range(3)

os.makedirs("photos", exist_ok=True)
os.makedirs("reports", exist_ok=True)

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    context.user_data.clear()
    context.user_data["photos"] = []
    context.user_data["captions"] = []

    await update.message.reply_text(
        "Enter report title:"
    )
    return TITLE

async def get_title(update: Update, context: ContextTypes.DEFAULT_TYPE):
    context.user_data["report_title"] = update.message.text
    await update.message.reply_text(
        "Send Photo 1"
    )
    return PHOTO

async def get_photo(update: Update, context: ContextTypes.DEFAULT_TYPE):
    count = len(context.user_data["photos"]) + 1

    photo = update.message.photo[-1]
    file = await photo.get_file()

    filename = f"photos/photo_{count}.jpg"
    await file.download_to_drive(filename)

    context.user_data["photos"].append(filename)

    await update.message.reply_text(
        f"Send caption for Photo {count}"
    )

    return CAPTION

async def get_caption(update: Update, context: ContextTypes.DEFAULT_TYPE):
    caption = update.message.text
    context.user_data["captions"].append(caption)

    count = len(context.user_data["photos"])

    if count < 6:
        await update.message.reply_text(
            f"Send Photo {count+1}"
        )
        return PHOTO

    pdf_file = create_pdf(
        context.user_data["report_title"],
        context.user_data["photos"],
        context.user_data["captions"],
    )

    await update.message.reply_document(
        document=open(pdf_file, "rb")
    )

    await update.message.reply_text(
        "PDF generated successfully."
    )

    return ConversationHandler.END

def create_pdf(title, photos, captions):
    pdf_path = "reports/site_report.pdf"

    doc = SimpleDocTemplate(
        pdf_path,
        pagesize=landscape(A4)
    )

    styles = getSampleStyleSheet()

    elements = []

    elements.append(
        Paragraph(title, styles["Title"])
    )

    elements.append(Spacer(1, 20))

    rows = []

    for i in range(0, 6, 2):
        img1 = Image(photos[i], width=220, height=140)
        img2 = Image(photos[i+1], width=220, height=140)

        rows.append([img1, img2])

        rows.append([
            Paragraph(captions[i], styles["BodyText"]),
            Paragraph(captions[i+1], styles["BodyText"]),
        ])

    table = Table(rows)

    table.setStyle(
        TableStyle([
            ("GRID", (0,0), (-1,-1), 1, colors.black),
            ("VALIGN", (0,0), (-1,-1), "MIDDLE"),
        ])
    )

    elements.append(table)

    doc.build(elements)

    return pdf_path

async def cancel(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await update.message.reply_text("Cancelled.")
    return ConversationHandler.END

def main():
    app = Application.builder().token(TOKEN).build()

    conv = ConversationHandler(
        entry_points=[CommandHandler("start", start)],
        states={
            TITLE: [
                MessageHandler(
                    filters.TEXT & ~filters.COMMAND,
                    get_title
                )
            ],
            PHOTO: [
                MessageHandler(
                    filters.PHOTO,
                    get_photo
                )
            ],
            CAPTION: [
                MessageHandler(
                    filters.TEXT & ~filters.COMMAND,
                    get_caption
                )
            ],
        },
        fallbacks=[CommandHandler("cancel", cancel)],
    )

    app.add_handler(conv)

    print("Bot started...")

    app.run_polling()

if __name__ == "__main__":
    main()
