import pandas as pd

def clean_dataframe(df):
    df = df.dropna(how="all")

    if df.shape[0] > 1:
        df.columns = df.iloc[0]
        df = df[1:]

    df = df.astype(str).apply(lambda col: col.str.strip())

    return df
