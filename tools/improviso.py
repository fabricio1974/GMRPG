#!/usr/bin/env python3
"""Banco de improviso: rostos e lugares sem dono.
  improviso.py                       # quantos livres por tipo
  improviso.py lista bandido         # os livres de um tipo
  improviso.py sortear bandido 3     # sorteia rosto, nome, jeito, vontade e fraqueza (nao marca)
  improviso.py usar bandido-04 "Nome, onde e quando"   # marca como usado; depois commit
"""
import json,os,random,sys
F=os.path.join(os.path.dirname(os.path.abspath(__file__)),'improviso.json');A=json.load(open(F))
LUGAR={'rua','trilha','interior','fogueira','costa'};BICHO={'fera','monstro','morto'}
H='Thanos Vrakas|Sotiris Kaplanis|Lakis Moros|Petros Karvounis|Stamatis Lygeros|Manolis Tsakas|Christos Drakos|Vaggelis Roupas|Nektarios Pikros|Yorgos Skaltsas|Aristos Kefalas|Fotis Marangos|Pavlos Tzoumas|Ilias Kourtis|Spyros Matsoukas|Takis Bouzos|Memos Rallakis|Argyris Vlahos|Kosmas Trikas|Zisis Garos'.split('|')
M='Despina Vrana|Katina Loukou|Stella Kourti|Vaso Triantou|Marina Skoura|Rena Pagoni|Olga Makri|Foteini Zarka|Lena Kapsali|Eftychia Moraiti|Dora Vlachou|Tasoula Gerou'.split('|')
JEITO='fala baixo e obriga todos a chegar perto|ri antes da própria piada|nunca termina a|repete a última palavra dos outros|come o tempo todo|conta moeda enquanto conversa|chama todo mundo de primo|cospe antes de mentir|pede desculpa por tudo|olha sempre para a porta|assobia quando está nervoso|corrige o português dos outros'.replace('nunca termina a|','nunca termina uma frase|').replace('português','grego').split('|')
QUER='voltar para casa antes de escurecer|pagar uma dívida que não é dele|impressionar quem manda|não ser reconhecido|um par de botas decente|vingar um cachorro|dormir numa cama|que alguém pergunte o nome da filha|sair desse serviço hoje|provar que não é covarde'.split('|')
FRACO='joelho ruim: cai fácil|medo de altura|enxerga mal de longe|não sabe nadar|acredita em qualquer agouro|não bate em quem o faz rir|a arma é emprestada|deve dinheiro a alguém do grupo|para tudo por comida|está descalço de um pé'.split('|')
mul=lambda x:x['tipo']=='bandida' or any(p in x['desc'] for p in('mulher','velha','dona '))
def fim():json.dump(A,open(F,'w'),ensure_ascii=False,indent=0)
a=sys.argv[1:]
if not a:
    t={}
    for x in A:t.setdefault(x['tipo'],[0,0]);t[x['tipo']][0]+=not x['usada'];t[x['tipo']][1]+=1
    print(__doc__);[print(f'{k:11} {v[0]} livres de {v[1]}') for k,v in t.items()]
elif a[0]=='lista':[print(x['id'],'|',x['desc'],'|',x['img']) for x in A if x['tipo']==a[1] and not x['usada']]
elif a[0]=='sortear':
    L=[x for x in A if x['tipo']==a[1] and not x['usada']];n=min(int(a[2]) if len(a)>2 else 1,len(L));us=' '.join(x['usada'] or '' for x in A);nomes=set()
    if not L:sys.exit('nenhum livre neste tipo')
    for x in random.sample(L,n):
        print('\n'+x['id'],'|',x['desc'],'|',x['img'],'| wide' if x['wide'] else '')
        if x['tipo'] in LUGAR|BICHO:continue
        c=[q for q in (M if mul(x) else H) if q not in us and q not in nomes] or (M if mul(x) else H);q=random.choice(c);nomes.add(q)
        print('  ',q,'·',random.choice(JEITO),'\n   quer',random.choice(QUER),'\n   fraqueza:',random.choice(FRACO))
elif a[0]=='usar':
    x=next(x for x in A if x['id']==a[1])
    if x['usada']:sys.exit('já usada: '+x['usada'])
    x['usada']=a[2];fim();print('marcada',x['id'],x['img'])
else:sys.exit(__doc__)
