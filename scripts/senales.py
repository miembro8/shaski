# Señales de la ficha del cliente: reglas simples para conversar con él.
# No usan edad ni género. La probabilidad la calcula el modelo; esto solo ayuda a explicar.


def num(x):
    """Convierte un texto del CSV a número (None si está vacío)."""
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def senales(c):
    """Devuelve la lista de señales que cumple un cliente (una fila del CSV de la competencia)."""
    s = []
    if (num(c['NROENT_USO_TARJ_RCC']) or 0) >= 2:
        s.append('tarjetas')        # usa tarjeta en 2 o más entidades
    if (num(c['NROENT_DIR_CONSUMO_RCC_3M']) or 0) >= 3:
        s.append('consumo')         # deuda de consumo en 3 o más entidades
    elif (num(c['NROENT_TOT_RCC']) or 0) >= 4:
        s.append('entidades')       # debe en 4 o más entidades
    sow = num(c['SOW_ENT'])
    if sow is not None and sow < 50:
        s.append('reparte')         # menos de la mitad de su deuda está con nosotros
    pend = num(c['MESES_PENDIENTES_MAX'])
    if pend is not None and pend <= 3:
        s.append('termina')         # le quedan 3 meses o menos para terminar de pagarnos
    if (num(c['NRO_DESEMBOLSOS_ENT_ULT60M']) or 0) >= 6:
        s.append('frecuente')       # 6 o más créditos con nosotros en 5 años
    if sow is not None and sow >= 100:
        s.append('solo_aqui')       # toda su deuda está con nosotros
    if (num(c['NROENT_DIR_CONSUMO_RCC_3M']) or 0) == 0:
        s.append('sin_consumo')     # no tiene deuda de consumo
    return s
