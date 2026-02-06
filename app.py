from flask import Flask, render_template, send_from_directory
from pathlib import Path

app = Flask(__name__)
DATA_DIR = Path(__file__).resolve().parent


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/data/<path:filename>")
def data_files(filename):
    return send_from_directory(DATA_DIR, filename)


if __name__ == "__main__":
    app.run(debug=True)