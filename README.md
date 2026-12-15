# Laboratorio Electoral: Intervalo de Confianza para la Diferencia de Proporciones (\(p_1 - p_2\))

Aplicativo interactivo diseñado para la clase con **Olga** (`2026-12-15`) sobre estimación por intervalos de confianza para la **diferencia de dos proporciones poblacionales independientes** ($p_1 - p_2$), ambientado como una firma encuestadora que compara a dos candidatos (**Sofía Morales** vs **Carlos Mendoza**) y evalúa si existe **empate técnico**.

## Características principales
- **Mismo formato visual y mecánico de las sesiones previas:** Marcador de aciertos (`1 = Δ dentro`, `0 = Fuera`), cobertura empírica, ventaja real oculta (`🔒 Oculta`) hasta verificar, y flujo `1. Encuestar` → `2. Verificar Δ real` → `⚡ +1 Encuesta` / `+5` / `+20` / `🔄 Nueva elección 🔒`.
- **Empate técnico en vivo:** Línea vertical en `0 (Empate técnico)` con insignia automática y conclusión redactada en lenguaje de firma encuestadora.
- **Tabla de Walpole por defecto ($1 - \alpha/2$):** La pestaña 2 abre en modo **cola izquierda** (`0,9500`, `0,9750`, `0,9950`) para coincidir exactamente con el uso de tabla en clase.
- **Tamaño muestral ideal para dos proporciones:** Calcula $n_1 = n_2 \ge \frac{Z_{1-\alpha/2}^2[p_1(1-p_1)+p_2(1-p_2)]}{E^2}$ y muestra por qué comparar dos candidatos requiere el doble de encuestados por grupo ($n = 2\,135$ c/u para $\pm 3\,\text{pp}$ al $95\,\%$).
