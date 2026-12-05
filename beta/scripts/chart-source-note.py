import io,sys,zipfile
from pathlib import Path
import openpyxl
target=Path(sys.argv[1]);new=io.BytesIO()
with zipfile.ZipFile(target) as source,zipfile.ZipFile(new,'w',zipfile.ZIP_DEFLATED) as out:
    for item in source.infolist():
        data=source.read(item.filename)
        if '/embeddings/' in item.filename and item.filename.endswith('.xlsx'):
            book=openpyxl.load_workbook(io.BytesIO(data));sheet=book.active
            sheet.cell(sheet.max_row+2,1,'Source: FindBack beta/tasks.json, 2026-12-05. Total 36 SP; completed 25 SP. Estimates, not hours.')
            sheet.column_dimensions['A'].width=30
            for row in sheet:
                for cell in row:
                    if cell.value is not None: cell.font=openpyxl.styles.Font(name='Microsoft YaHei',size=11)
            stream=io.BytesIO();book.save(stream);data=stream.getvalue()
        out.writestr(item,data)
target.write_bytes(new.getvalue())

