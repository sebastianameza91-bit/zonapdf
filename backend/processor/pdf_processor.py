import pdfplumber
import pandas as pd
import os
from utils.cleaner import clean_dataframe

def process_pdf(filepath, output_folder):
    dfs = []

    with pdfplumber.open(filepath) as pdf:
        for page in pdf.pages:
            tables = page.extract_tables()

            for table in tables:
                if table:
                    df = pd.DataFrame(table)
                    df = clean_dataframe(df)
                    dfs.append(df)

    if not dfs:
        raise Exception("No tables found")

    final_df = pd.concat(dfs, ignore_index=True)

    output_path = os.path.join(
        output_folder,
        os.path.basename(filepath).replace(".pdf", ".xlsx")
    )

    final_df.to_excel(output_path, index=False)

    return output_path
