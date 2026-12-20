"""Evaluate exported candidate scores against independently collected relevance labels.
Usage: python research/evaluate.py recommendations.csv labels.csv --split-date YYYY-MM-DD --catalog-size N
labels.csv columns: recommendation_batch_id,dress_id,relevance (0..2),size_violation (optional 0/1).
Uses only standard library. No model is trained or deployed by this script.
"""
import argparse
import csv
import json
import math
import time
from collections import defaultdict

def metrics(groups, alpha, k, catalog_size):
    started = time.perf_counter()
    precision, ndcg, recall, violations = [], [], [], []
    covered = set()
    for rows in groups.values():
        ranked = sorted(rows, key=lambda r: (-(alpha * float(r['compatibility_score']) + (1-alpha) * float(r['popularity_score'])), int(r['dress_id'])))
        top = ranked[:k]
        covered.update(r['dress_id'] for r in top)
        relevant = sum(float(r['relevance']) > 0 for r in rows)
        hits = sum(float(r['relevance']) > 0 for r in top)
        precision.append(hits / k)
        if relevant:
            recall.append(hits / relevant)
        def dcg(values):
            return sum((2**float(v)-1)/math.log2(i+2) for i, v in enumerate(values))
        ideal = dcg(sorted([r['relevance'] for r in rows], key=float, reverse=True)[:k])
        ndcg.append(dcg([r['relevance'] for r in top])/ideal if ideal else 0)
        violations.extend(int(r['size_violation']) for r in top if r.get('size_violation') in ('0', '1'))
    mean = lambda values: sum(values)/len(values) if values else None
    return dict(alpha=alpha,beta=1-alpha,precision_at_k=mean(precision),ndcg_at_k=mean(ndcg),recall_at_k=mean(recall),catalog_coverage=len(covered)/catalog_size,size_violation_rate=mean(violations),execution_ms=(time.perf_counter()-started)*1000,batches=len(groups))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('recommendations')
    parser.add_argument('labels')
    parser.add_argument('--split-date', required=True)
    parser.add_argument('--catalog-size', type=int, required=True)
    parser.add_argument('--k', type=int, default=5)
    args=parser.parse_args()
    if args.k < 1 or args.catalog_size < 1:
        parser.error('k and catalog-size must be positive')
    with open(args.labels,encoding='utf-8-sig',newline='') as f:
        labels={}
        for row in csv.DictReader(f):
            key=(row['recommendation_batch_id'],row['dress_id'])
            if key in labels:
                raise ValueError('Duplicate relevance label')
            if float(row['relevance']) not in (0, 1, 2):
                raise ValueError('Invalid relevance label')
            labels[key]=row
    validation,test=defaultdict(list),defaultdict(list)
    with open(args.recommendations,encoding='utf-8-sig',newline='') as f:
        for row in csv.DictReader(f):
            key=(row['recommendation_batch_id'],row['dress_id'])
            if key not in labels:
                raise ValueError('Every exported candidate requires an independent label')
            group=validation if row['created_at'][:10]<args.split_date else test
            group[row['recommendation_batch_id']].append({**row,**labels[key]})
    if not validation or not test:
        raise ValueError('Both chronological validation and held-out test batches required')
    grid=[metrics(validation,a/10,args.k,args.catalog_size) for a in range(11)]
    best=max(grid,key=lambda row:(row['ndcg_at_k'],row['precision_at_k']))
    print(json.dumps(dict(validation_grid=grid,test_optimized=metrics(test,best['alpha'],args.k,args.catalog_size),test_content=metrics(test,1,args.k,args.catalog_size),test_popularity=metrics(test,0,args.k,args.catalog_size),test_fixed_hybrid=metrics(test,.7,args.k,args.catalog_size)),indent=2))
if __name__ == '__main__':
    main()
