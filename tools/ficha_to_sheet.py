#!/usr/bin/env python3
"""Mestre: converte a ficha do Supabase (rpg_fichas.dados) no doc sheet/icaro do site.
Uso: python3 ficha_to_sheet.py ficha.json > sheet.json"""
import json, sys
d = json.load(open(sys.argv[1]))
A = d['atributos']; m = lambda v: (v - 10) // 2
sg = lambda n: f"+{n}" if n >= 0 else f"−{-n}"
prof = 2 + (d['nivel'] - 1) // 4
NOMES = {'for': 'FOR', 'des': 'DES', 'con': 'CON', 'int': 'INT', 'sab': 'SAB', 'car': 'CAR'}
PER = {'atletismo': 'Atletismo', 'percepcao': 'Percepção', 'sobrevivencia': 'Sobrevivência', 'intimidacao': 'Intimidação'}
ca = d['armadura']['base'] + m(A['des']) + d['armadura'].get('escudo', 0)
cls = ' / '.join(f"{c['nome']} {c['nivel']}" + (f" ({c['subclasse']})" if c.get('subclasse') else '') for c in d['classes'])
atk = []
for a in d['ataques']:
    b = prof + m(A[a['atributo']]) + a.get('bonus', 0)
    atk.append(f"{a['nome']} ({a['atributo'].upper()}): {sg(b)} · {a['dano']}{sg(m(A[a['atributo']]))} {a.get('tipo','').lower()} · {a.get('notas','')}".strip(' ·'))
res = [f"{r['nome']}: {r['max']-r['usados']}/{r['max']} (recupera no descanso {r['reset']})" for r in d['recursos']]
car = [f"{c['nome']} — {c['descricao'][:220]}" for c in d['caracteristicas'] if c['nome'] not in ('Manobras de Outros Livros',)]
tem = [f"{t['nome']} — {t['descricao']}" for t in d['roguelike']['itens']]
eq = [f"{e['nome']}" + (f" ×{e['qtd']}" if e['qtd'] > 1 else '') + (f" — {e['notas']}" if e.get('notas') else '') for e in d['equipamentos']]
mo = d['moedas']
out = {"title": d['nome'], "sections": [
  {"h": "Identidade", "items": [f"{d['raca']} · {cls} · antecedente {d['antecedente']}", "Arma de família: a lança que Dédalo forjou"]},
  {"h": "Números", "items": [
     f"PV {d['pv']}/{d['pvMax']} · CA {ca} ({d['armadura']['nome']}) · Deslocamento {d['deslocamentos']['andar']['base']} m · Visão no Escuro 18 m",
     ' · '.join(f"{NOMES[k]} {A[k]} ({sg(m(A[k]))})" for k in NOMES),
     f"Proficiência {sg(prof)} · Salvaguardas: " + ', '.join(NOMES[k] for k, v in d['salvaguardas'].items() if v),
     "Perícias: " + ', '.join(f"{PER.get(k,k)} {sg(prof+m(A[{'atletismo':'for','percepcao':'sab','sobrevivencia':'sab','intimidacao':'car'}.get(k,'sab')]))}" for k in d['pericias']),
     f"Bolsa: {mo['po']} po" + (f" · {mo['pp']} pp" if mo['pp'] else '')]},
  {"h": "Ataques", "items": atk},
  {"h": "Recursos", "items": res},
  {"h": "Têmperas", "items": tem},
  {"h": "Características", "items": car},
  {"h": "Equipamento", "items": eq},
]}
print(json.dumps(out, ensure_ascii=False))
