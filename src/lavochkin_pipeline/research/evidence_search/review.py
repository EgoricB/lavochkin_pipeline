"""Refine saved Evidence Search candidates; existing index/reports remain unchanged."""
import argparse
from collections import defaultdict
from datetime import datetime,timezone
import hashlib
import html
import json
from pathlib import Path
import re
import sys
from types import SimpleNamespace
import uuid

NEGATIVE_QUERY='What are the launch date, orbit altitude, orbital period, propulsion systems, publication metadata and bibliography of the spacecraft?'


def normalize(text):
    return re.sub(r'\s+',' ',text).strip()


def damage_flags(text,is_list):
    flags=[];clean=normalize(text)
    if re.search(r'(?i)\b(contract no|accession number|gpo price|cfsti|hard copy|microfiche)\b',text):
        flags.append('publication_metadata')
    if clean and clean[-1] not in '.;!?':flags.append('possibly_incomplete_statement')
    if text.count('(')!=text.count(')') or text.count('[')!=text.count(']'):
        flags.append('unbalanced_parenthesis_or_citation')
    if re.search(r'[a-z]{2,}-\s*\n\s*(?:The|These|This|A|An)\b',text):
        flags.append('interrupted_hyphenation')
    if re.search(r'\b(?:of the|for the|in the|on the)\s*\n\s*(?:The|A|An)\b',text):
        flags.append('possible_interleaved_lines')
    if re.search(r'(?m)^\s*(?:\(\*|\*\*|\d+\.\s*$)',text):
        flags.append('possible_footnote_or_page_interruption')
    first=re.match(r'\s*([A-Za-z]+)',text)
    if first and first.group(1)[0].islower() and not is_list:
        flags.append('possible_sentence_fragment')
    return list(dict.fromkeys(flags))


def extract_items(text):
    marks=list(re.finditer(r'(?m)^[ \t]*[-–]{1,2}[ \t]*',text))
    # Page/summary separators are boundaries, not a reason to discard preceding sentences.
    separators=list(re.finditer(r'(?m)^\s*(?:\*\s*\*\s*\*|SUMMARY)\s*$',text))
    starts=[(m.start(),m.end(),'bullet') for m in marks]
    starts += [(m.start(),m.end(),'separator') for m in separators]
    starts.sort()
    intervals=[]
    begin=0;kind=False
    for a,b,label in starts:
        if a>begin:intervals.append((begin,a,kind))
        begin=b;kind=label=='bullet'
    if begin<len(text):intervals.append((begin,len(text),kind))
    if not intervals:intervals=[(0,len(text),False)]
    result=[]
    for left,right,is_list in intervals:
        for start,end in sentence_spans(text,left,right):
            if end-start<=1800:result.append((start,end,is_list))
    return result


def source_quotes(index,mapping,start,end):
    from .core import make_quote,validate_quote
    quotes=[]
    for row,left,right in mapping:
        lo=max(start,left);hi=min(end,right)
        if hi>lo:
            quote=make_quote(index.records[row],lo-left,hi-left)
            validate_quote(index.records,quote)
            quotes.append(quote)
    if not quotes:raise ValueError('Candidate lost its source mapping')
    return quotes


def refine(args):
    from .core import Index,parent_units,parent_text,sha256,read_json,validate_quote,fingerprint,similar
    from .models import Reranker,device_name,REVISION
    from .report import verify_report
    if args.max_items<1 or args.batch_size<1:raise ValueError('Limits must be positive')
    if not 0<args.duplicate_cosine<=1:raise ValueError('duplicate-cosine must be in (0,1]')
    folder=args.report_dir
    if folder is None:
        folders=sorted((p for p in args.search_root.iterdir() if p.is_dir() and (p/'evidence.json').is_file()),key=lambda p:p.name)
        if not folders:raise ValueError('No saved search reports found')
        folder=folders[-1]
    saved=read_json(folder/'evidence.json')
    index=Index(Path(saved['index_path']))
    verify_report(folder,index)
    query=saved['question']
    ids=[]
    for item in saved.get('candidate_ranking',[]):
        sid=item.get('segment_id')
        if sid in index.by_id:ids.append(index.by_id[sid])
    if not ids:
        ids=[index.by_id[item['citation']['segment_id']] for item in saved['evidence']]
    # Preserve one candidate per exact text; full parent context is retained in each mapping.
    proposals=[];seen=set()
    for unit in parent_units(index,list(dict.fromkeys(ids))):
        text,mapping=parent_text(index,unit)
        for start,end,is_list in extract_items(text):
            excerpt=text[start:end]
            key=normalize(excerpt)
            if key in seen:continue
            seen.add(key)
            proposals.append({'text':excerpt,'parent_start':start,'parent_end':end,
                              'source_id':index.records[unit[0]]['source_id'],
                              'ntrs_id':index.records[unit[0]]['ntrs_id'],
                              'flags':damage_flags(excerpt,is_list),
                              'citations':source_quotes(index,mapping,start,end)})
    if not proposals:raise ValueError('No mapped candidate items extracted')
    print(f'Checking {len(proposals)} extracted candidates...',flush=True)
    # Every temporary scoring item is independent; no accidental parent grouping.
    records=[{'segment_id':f'item-{i}','source_id':p['source_id'],
              'parent_fragment_id':f'item-{i}','start':0,'end':len(p['text']),'text':p['text']}
             for i,p in enumerate(proposals)]
    temporary_index=SimpleNamespace(records=records)
    reranker=Reranker(device_name(args.device))
    target,_=reranker.score(query,temporary_index,list(range(len(records))),args.batch_size)
    control,_=reranker.score(NEGATIVE_QUERY,temporary_index,list(range(len(records))),args.batch_size)
    reranker.close()
    print('Checking semantic duplicates locally...',flush=True)
    embeddings=document_vectors(proposals,index.config,device_name(args.device))
    previous_vectors=[]
    accepted=[];review=[];rejected=[];fingerprints=[]
    ordered=sorted(range(len(proposals)),key=lambda i:(-target.get(i,float('-inf')),i))
    for i in ordered:
        item=proposals[i]
        item.update({'query_logit':target.get(i), 'control_logit':control.get(i),
                     'margin':target.get(i,float('-inf'))-control.get(i,float('-inf'))})
        if i not in target or i not in control:
            item['decision']='not_scored';rejected.append(item);continue
        if item['margin']<args.margin:
            item['decision']='control_or_low_margin';rejected.append(item);continue
        if item['flags']:
            item['decision']='needs_original_review';review.append(item);continue
        fp=fingerprint(item['text'])
        if any(similar(fp,old,.85) for old in fingerprints) or semantic_duplicate(embeddings[i],previous_vectors,args.duplicate_cosine):
            item['decision']='near_duplicate';rejected.append(item);continue
        fingerprints.append(fp)
        previous_vectors.append(embeddings[i])
        item['decision']='candidate_support_unverified';accepted.append(item)
    shown=accepted[:args.max_items]
    review_shown=review[:args.max_items]
    now=datetime.now(timezone.utc)
    dest=args.output_root/(now.strftime('%Y%m%dT%H%M%SZ')+'-'+uuid.uuid4().hex[:8])
    dest.mkdir(parents=True,exist_ok=False)
    # Quote text, offsets and hashes are checked against the original index before export.
    for item in proposals:
        for quote in item['citations']:validate_quote(index.records,quote)
    result={'schema':'item-relevance-review-1','query':query,'input_report':str(folder.resolve()),
            'input_evidence_sha256':sha256(folder/'evidence.json'),'index_files':index.manifest['files'],
            'reranker_revision':REVISION,'negative_control_query':NEGATIVE_QUERY,
            'margin_threshold':args.margin,'semantic_duplicate_cosine':args.duplicate_cosine,'semantic_duplicate_threshold_calibrated':False,'threshold_calibrated':False,'semantic_support_verified':False,
            'note':'Query-control comparison is a heuristic. Positive margins do not prove relevance or entailment; OCR flags are incomplete.',
            'accepted':accepted,'needs_original_review':review,'rejected':rejected}
    (dest/'review.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    lines=['# Проверка описаний по вопросу','',f'Вопрос: {query}','','## Предварительно отобранные описания','',
           'Пункты повторно оценены по вопросу и контрольному запросу о запуске, орбите и служебных данных. '
           'Это эвристический отбор, не подтверждение истинности, полноты или смысловой обоснованности.','']
    if shown:
        lines+=['| Описание из источника | Цитата |','|---|---|']
        for n,item in enumerate(shown,1):
            text=html.escape(normalize(item['text'])).replace('|','&#124;')
            lines.append(f'| {text} | [R{n}], NTRS {item["ntrs_id"]} |')
    else:lines+=['После отбора нет описаний без обнаруженных структурных признаков повреждения. Это не означает, что в корпусе нет ответа.']
    lines+=['','## Нужна проверка оригинала','',
            'Эти отрывки могут быть полезны, но не включены в основную таблицу из-за структуры OCR. Отсутствие флага у других отрывков не гарантирует исправность текста.','']
    for n,item in enumerate(review_shown,1):
        lines += [f'### [U{n}] NTRS {item["ntrs_id"]}',', '.join(item['flags']),'',
                  '<pre>'+html.escape(item['text'])+'</pre>','']
    lines+=['## Проверяемые цитаты','']
    for prefix,items in [('R',shown),('U',review_shown)]:
        for n,item in enumerate(items,1):
            lines += [f'### [{prefix}{n}]','']
            for quote in item['citations']:
                lines += [f"Сегмент `{quote['segment_id']}`; локальные координаты {quote['local_start']}–{quote['local_end']}; SHA256 `{quote['sha256']}`.",'',
                          '<pre>'+html.escape(quote['quote'])+'</pre>','']
    lines+=['## Ограничения','',
            '- Контрольный запрос рассчитан на вопросы о научной аппаратуре, не универсален.',
            '- Порог разницы логитов не откалиброван на размеченном наборе вопросов.',
            '- Повреждения OCR обнаруживаются частично; перестановка строк автоматически не исправляется.',
            '- Сопоставление приборов и назначений не считается установленным только по оценке модели.',
            '- Все отобранные и отклонённые пункты с причинами сохранены в review.json.']
    report=dest/'answer.md';report.write_text('\n'.join(lines),encoding='utf-8')
    audit={'literal_quotes_checked_against_original_index':True,'semantic_support_verified':False,
           'files':{name:sha256(dest/name) for name in ['answer.md','review.json']}}
    (dest/'audit.json').write_text(json.dumps(audit,indent=2),encoding='utf-8')
    print(json.dumps({'status':'completed','candidates':len(proposals),'selected':len(shown),
                      'flagged_for_review':len(review),'report':str(report.resolve())},ensure_ascii=False,indent=2))
    if args.open_report:
        import os
        if os.name=='nt':os.startfile(str(report.resolve()))


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--report-dir",
        type=Path,
        required=True,
        help="Конкретная папка результата search с evidence.json и audit.json",
    )
    p.add_argument('--search-root',type=Path,default=Path("data/research/verified-search"))
    p.add_argument('--output-root',type=Path,default=Path("data/research/item-review"))
    p.add_argument('--device',choices=['auto','cuda','cpu'],default='auto')
    p.add_argument('--batch-size',type=int,default=2)
    p.add_argument('--margin',type=float,default=.5)
    p.add_argument('--duplicate-cosine',type=float,default=.94)
    p.add_argument('--max-items',type=int,default=12)
    p.add_argument('--open-report',action='store_true')
    a=p.parse_args()
    try:refine(a)
    except Exception as exc:p.exit(1,f'Item review failed: {exc}\n')




# sentence-review-patch-1
_ABBREVIATIONS={'ref','refs','fig','figs','eq','eqs','dr','mr','mrs','prof','no','nos','vol','pp','approx','vs','al','e.g','i.e'}


def sentence_spans(text,left=0,right=None):
    right=len(text) if right is None else right
    start=left;depth=0;i=left
    while i<right:
        char=text[i]
        if char in '([':depth+=1
        elif char in ')]':depth=max(0,depth-1)
        if char in '.;!?' and depth==0:
            prefix=text[start:i]
            match=re.search(r'([A-Za-z.]+)$',prefix)
            word=match.group(1).lower().strip('.') if match else ''
            decimal=char=='.' and i>left and i+1<right and text[i-1].isdigit() and text[i+1].isdigit()
            initial=char=='.' and match is not None and len(match.group(1))==1
            abbreviation=char=='.' and word in _ABBREVIATIONS
            if not decimal and not initial and not abbreviation and (i+1==right or text[i+1].isspace()):
                a=start;b=i+1
                while a<b and text[a].isspace():a+=1
                if b-a>=25:yield a,b
                start=i+1
        i+=1
    a=start;b=right
    while a<b and text[a].isspace():a+=1
    while b>a and text[b-1].isspace():b-=1
    if b-a>=25:yield a,b


def semantic_duplicate(vector,previous,threshold):
    if vector is None:return False
    return any(old is not None and float(vector @ old)>=threshold for old in previous)


def proposal_vectors(proposals, model):
    """Pool all token windows, including excerpts longer than a single embedding."""
    import numpy as np
    from .models import split_exact

    tokenizer = model.tokenizer
    budget = model.max_seq_length - tokenizer.num_special_tokens_to_add(pair=False)
    chunks = []
    groups = []
    for proposal in proposals:
        text = proposal["text"]
        start = len(chunks)
        if len(tokenizer(text, truncation=False)["input_ids"]) <= model.max_seq_length:
            chunks.append(text)
        else:
            for a, b in split_exact(text, tokenizer, budget, overlap=0):
                window = text[a:b]
                if len(tokenizer(window, truncation=False)["input_ids"]) > model.max_seq_length:
                    raise ValueError("Embedding window exceeds the token budget after splitting")
                chunks.append(window)
        groups.append((start, len(chunks)))
        proposal["embedding_windows"] = len(chunks) - start
    if not chunks:
        return [None] * len(proposals)
    vectors = model.encode(
        chunks, prompt="", normalize_embeddings=True, convert_to_numpy=True,
        batch_size=16, show_progress_bar=False,
    )
    if len(vectors) != len(chunks) or not np.isfinite(vectors).all():
        raise ValueError("Invalid deduplication embeddings")
    result = []
    for start, stop in groups:
        if start == stop:
            result.append(None)
            continue
        vector = vectors[start:stop].mean(axis=0)
        norm = float(np.linalg.norm(vector))
        result.append(vector / norm if norm else None)
    return result


def document_vectors(proposals, config, device):
    import gc
    import torch
    from sentence_transformers import SentenceTransformer

    model = SentenceTransformer(
        config["model"], revision=config["revision"], device=device, local_files_only=True,
    )
    try:
        return proposal_vectors(proposals, model)
    finally:
        del model
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()


if __name__=='__main__':main()
