import os
import re
import json
import pypdf

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RES_PATH = os.path.join(BASE_DIR, "RESULTADO POR CATEGORIA_Barbosa.pdf")
DIP_PATH = os.path.join(BASE_DIR, "Diplomas", "DIPLOMAS barbosa.pdf")
OUT_JSON = os.path.join(BASE_DIR, "data.json")

def generate():
    if not os.path.exists(DIP_PATH):
        print(f"Error: Diplomas PDF not found at {DIP_PATH}")
        return
    if not os.path.exists(RES_PATH):
        print(f"Error: Results PDF not found at {RES_PATH}")
        return

    # 1. Parse Diplomas
    print("Parsing diplomas PDF...")
    reader_dip = pypdf.PdfReader(DIP_PATH)
    diplomas = {}
    for i, page in enumerate(reader_dip.pages):
        text = page.extract_text()
        lines = [l.strip() for l in text.split("\n") if l.strip()]
        
        name = None
        if 'DE LA CATEGORIA' in lines:
            idx = lines.index('DE LA CATEGORIA')
            if idx + 1 < len(lines):
                name = lines[idx + 1]
                
        gender = None
        gender_idx = -1
        for idx, line in enumerate(lines):
            if line in ['FEMENINA', 'MASCULINA']:
                gender = line
                gender_idx = idx
                break
                
        dorsal = None
        if gender_idx > 0:
            dorsal = lines[gender_idx - 1]
            
        time_str = None
        if 'TIEMPO PISTOLA' in lines:
            idx = lines.index('TIEMPO PISTOLA')
            if idx + 1 < len(lines):
                time_str = lines[idx + 1]
                
        pos_cat = None
        pos_gen = None
        for line in lines:
            match = re.search(r'(\d+)\.\s*/\s*(\d+)\s+(\d+)\.\s*/\s*(\d+)', line)
            if match:
                pos_cat = f"{match.group(1)}/{match.group(2)}"
                pos_gen = f"{match.group(3)}/{match.group(4)}"
                break
                
        if dorsal:
            diplomas[dorsal] = {
                "diploma_page": i + 1,
                "dorsal": dorsal,
                "name": name,
                "gender": gender,
                "time": time_str,
                "pos_cat": pos_cat,
                "pos_gen": pos_gen
            }

    # 2. Parse Results PDF
    print("Parsing results PDF...")
    reader_res = pypdf.PdfReader(RES_PATH)
    results_text = ""
    for page in reader_res.pages:
        results_text += page.extract_text() + "\n"

    lines = [l.strip() for l in results_text.split("\n") if l.strip()]
    participants = []
    current_gender = "FEMENINA"

    i = 0
    while i < len(lines):
        line = lines[i]
        
        if "FEMENINA" in line:
            current_gender = "FEMENINA"
            i += 1
            continue
        elif "MASCULINA" in line:
            current_gender = "MASCULINA"
            i += 1
            continue
            
        match_finisher = re.match(r'^(\d+)\.\s+(\d+)$', line)
        match_dns = re.match(r'^DNS\s+(\d+)$', line)
        
        if match_finisher or match_dns:
            is_dns = bool(match_dns)
            rank = "DNS" if is_dns else match_finisher.group(1)
            dorsal = match_dns.group(1) if is_dns else match_finisher.group(2)
            
            if i + 1 < len(lines):
                details_line = lines[i+1]
                tokens = details_line.split()
                
                pace = None
                speed = None
                diff = None
                time_val = None
                
                if is_dns:
                    name_city_tokens = tokens[:-4]
                else:
                    time_idx = -1
                    for idx in range(len(tokens) - 5, 0, -1):
                        if re.match(r'^\d+:\d+:\d+$', tokens[idx]):
                            time_idx = idx
                            break
                    
                    if time_idx != -1:
                        time_val = tokens[time_idx]
                        name_city_tokens = tokens[:time_idx]
                        middle = tokens[time_idx+1 : -4]
                        diff = " ".join(middle) if middle else "--"
                        speed = tokens[-4] + " " + tokens[-3]
                        pace = tokens[-2] + " " + tokens[-1]
                    else:
                        name_city_tokens = tokens[:-5]
                        time_val = tokens[-5]
                        diff = "--"
                        speed = "--"
                        pace = "--"
                
                name_from_dip = None
                dip_info = diplomas.get(dorsal)
                if dip_info:
                    name_from_dip = dip_info["name"]
                    
                full_str = " ".join(name_city_tokens)
                if name_from_dip:
                    name = name_from_dip
                    name_len = len(name_from_dip)
                    idx = full_str.lower().find(name_from_dip.lower())
                    if idx != -1:
                        city = full_str[idx + name_len:].strip()
                    else:
                        city = ""
                else:
                    name = full_str
                    city = ""
                    
                participants.append({
                    "rank": rank,
                    "dorsal": dorsal,
                    "gender": current_gender,
                    "name": name,
                    "city": city,
                    "time": time_val if time_val else "--",
                    "diff": diff if diff else "--",
                    "speed": speed if speed else "--",
                    "pace": pace if pace else "--",
                    "is_dns": is_dns,
                    "diploma_page": dip_info["diploma_page"] if dip_info else None,
                    "pos_cat": dip_info["pos_cat"] if dip_info else None,
                    "pos_gen": dip_info["pos_gen"] if dip_info else None
                })
                i += 2
                continue
        i += 1

    # Save to data.json
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(participants, f, ensure_ascii=False, indent=2)
    
    print(f"Successfully generated {OUT_JSON} with {len(participants)} participants!")

if __name__ == "__main__":
    generate()
