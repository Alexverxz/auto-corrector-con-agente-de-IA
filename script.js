document.addEventListener("DOMContentLoaded", () => {
    class TrieNode {
        constructor() {
            this.children = {};
            this.isEndOfWord = false;
            this.palabraOriginal = "";
        }
    }

    class Trie {
        constructor() {
            this.root = new TrieNode();
        }

        normalizar(str) {
            return str
                .toLowerCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .trim();
        }

        insert(palabra) {
            let node = this.root;
            const limpia = this.normalizar(palabra);
            if (!limpia) return;

            for (const char of limpia) {
                if (!node.children[char]) {
                    node.children[char] = new TrieNode();
                }
                node = node.children[char];
            }
            node.isEndOfWord = true;
            node.palabraOriginal = palabra.toLowerCase().trim();
        }

        _buscarNodo(prefijo) {
            let node = this.root;
            const limpio = this.normalizar(prefijo);
            for (const char of limpio) {
                if (!node.children[char]) return null;
                node = node.children[char];
            }
            return node;
        }

        _recolectar(node, lista) {
            if (!node) return;
            if (node.isEndOfWord) lista.push(node.palabraOriginal);
            for (const char in node.children) {
                this._recolectar(node.children[char], lista);
            }
        }

        obtenerSugerencias(prefijo) {
            const nodo = this._buscarNodo(prefijo);
            const resultados = [];
            if (!nodo) return resultados;
            this._recolectar(nodo, resultados);
            return resultados;
        }
    }

    const triePalabras = new Trie();
    let reglasContextuales = [];
    let diccionarioLogico = new Set();
    let apiKeyAgente = sessionStorage.getItem("apiKeyAutocorrector") || "";

    const retosBase = [
        "El perro es un ",
        "El gato es un ",
        "Marte es un ",
        "Python es un ",
        "El corazón es un ",
        "El oro es un "
    ];

    const inputApiKey = document.getElementById("inputApiKey");
    const btnGuardarKey = document.getElementById("btnGuardarKey");
    const estadoAgente = document.getElementById("estadoAgente");
    const inputOracion = document.getElementById("inputOracion");
    const contadorChars = document.getElementById("contadorChars");
    const pistaContexto = document.getElementById("pistaContexto");
    const listaSugerencias = document.getElementById("listaSugerencias");
    const estadoPredictivo = document.getElementById("estadoPredictivo");
    const resultadoBox = document.getElementById("resultadoBox");
    const retosContenedor = document.getElementById("retosOraciones");
    const btnRevisar = document.getElementById("btnRevisar");
    const btnLimpiar = document.getElementById("btnLimpiar");

    if (apiKeyAgente) {
        inputApiKey.value = apiKeyAgente;
        estadoAgente.textContent = "Modo actual: Agente de IA conectado (con respaldo local)";
        estadoAgente.className = "form-text text-success small mt-1 fw-medium";
    }

    btnGuardarKey.addEventListener("click", () => {
        apiKeyAgente = inputApiKey.value.trim();
        if (apiKeyAgente) {
            sessionStorage.setItem("apiKeyAutocorrector", apiKeyAgente);
            estadoAgente.textContent = "Modo actual: Agente de IA conectado (con respaldo local)";
            estadoAgente.className = "form-text text-success small mt-1 fw-medium";
        } else {
            sessionStorage.removeItem("apiKeyAutocorrector");
            estadoAgente.textContent = "Modo actual: Local (Trie + Reglas)";
            estadoAgente.className = "form-text text-muted small mt-1";
        }
    });

    const normalizarTexto = (str) =>
        str
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9\s+]/g, "")
            .trim();

    retosBase.forEach((reto) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-outline-primary btn-sm";
        btn.textContent = reto.trim() + " ___";
        btn.addEventListener("click", () => {
            inputOracion.value = reto;
            resultadoBox.innerHTML = "";
            inputOracion.focus();
            inputOracion.dispatchEvent(new Event("input"));
        });
        retosContenedor.appendChild(btn);
    });

    fetch("biblioteca.json")
        .then((res) => {
            if (!res.ok) throw new Error("Error al cargar biblioteca.json");
            return res.json();
        })
        .then((data) => {
            const palabras = Array.isArray(data.palabrasLógicas) ? data.palabrasLógicas : [];
            palabras.forEach((p) => {
                const norm = normalizarTexto(p);
                if (norm) {
                    triePalabras.insert(p);
                    diccionarioLogico.add(norm);
                }
            });

            reglasContextuales = Array.isArray(data.reglasContextuales) ? data.reglasContextuales : [];
            reglasContextuales.forEach((r) => {
                const sugNorm = normalizarTexto(r.sugerencia);
                if (sugNorm) diccionarioLogico.add(sugNorm);
            });

            estadoPredictivo.textContent = "Biblioteca lista";
            estadoPredictivo.className = "badge text-bg-success";
        })
        .catch((err) => {
            console.error(err);
            estadoPredictivo.textContent = "Error al cargar JSON";
            estadoPredictivo.className = "badge text-bg-danger";
        });

    function detectarReglasEnOracion(texto) {
        const tokens = normalizarTexto(texto).split(/\s+/).filter(Boolean);
        return reglasContextuales.filter((regla) => {
            const claveNorm = normalizarTexto(regla.clave);
            return tokens.includes(claveNorm);
        });
    }

    inputOracion.addEventListener("input", () => {
        const texto = inputOracion.value;
        const maxLen = inputOracion.getAttribute("maxlength") || 80;
        contadorChars.textContent = `${texto.length} / ${maxLen} caracteres`;
        listaSugerencias.innerHTML = "";
        resultadoBox.innerHTML = "";

        if (!texto.trim()) {
            pistaContexto.textContent = "";
            estadoPredictivo.textContent = "Escribe una oración incompleta";
            estadoPredictivo.className = "badge text-bg-secondary";
            return;
        }

        const reglasCoincidentes = detectarReglasEnOracion(texto);
        const partes = texto.split(/\s+/);
        const terminaConEspacio = /\s$/.test(texto);
        const palabraActual = terminaConEspacio ? "" : partes[partes.length - 1];

        let sugerenciasLogicas = [];

        if (reglasCoincidentes.length > 0) {
            pistaContexto.textContent = `Contexto detectado: "${reglasCoincidentes[0].clave}"`;
            reglasCoincidentes.forEach((regla) => {
                const sug = regla.sugerencia.toLowerCase().trim();
                if (!palabraActual || normalizarTexto(sug).startsWith(normalizarTexto(palabraActual))) {
                    if (!sugerenciasLogicas.includes(sug)) {
                        sugerenciasLogicas.push(sug);
                    }
                }
            });
        } else {
            pistaContexto.textContent = "";
        }

        if (palabraActual.length >= 2) {
            const coincidenciasTrie = triePalabras.obtenerSugerencias(palabraActual);
            coincidenciasTrie.forEach((pal) => {
                if (!sugerenciasLogicas.includes(pal)) {
                    sugerenciasLogicas.push(pal);
                }
            });
        }

        if (sugerenciasLogicas.length > 0) {
            estadoPredictivo.textContent = `${sugerenciasLogicas.length} sugerencias lógicas`;
            estadoPredictivo.className = "badge text-bg-success";

            sugerenciasLogicas.slice(0, 6).forEach((sugerencia) => {
                const item = document.createElement("button");
                item.type = "button";
                item.className = "list-group-item list-group-item-action small py-2";
                item.innerHTML = `Completar con palabra lógica: <strong class="text-primary">${sugerencia}</strong>`;

                item.addEventListener("click", () => {
                    const baseSinUltima = terminaConEspacio
                        ? texto.trimEnd()
                        : partes.slice(0, -1).join(" ");

                    inputOracion.value = (baseSinUltima ? baseSinUltima + " " : "") + sugerencia;
                    contadorChars.textContent = `${inputOracion.value.length} / ${maxLen} caracteres`;
                    listaSugerencias.innerHTML = "";
                    estadoPredictivo.textContent = "Sugerencia aplicada";
                    estadoPredictivo.className = "badge text-bg-primary";
                    inputOracion.focus();
                });

                listaSugerencias.appendChild(item);
            });
        } else {
            estadoPredictivo.textContent = apiKeyAgente
                ? "Listo para consultar al agente de IA"
                : "Escribe o elige una oración";
            estadoPredictivo.className = "badge text-bg-info text-dark";
        }
    });

    async function consultarAgenteConApiKey(oracion) {
        const controlador = new AbortController();
        const temporizador = setTimeout(() => controlador.abort(), 10000);

        const promptSistema = `
Eres un autocorrector de completación lógica en español.
Analiza la oración: "${oracion}".
Responde ÚNICAMENTE con un objeto JSON válido (sin markdown ni texto extra) con esta estructura:
{
  "esLogica": true o false,
  "oracionCorregida": "oración corregida ortográficamente y completada de forma lógica",
  "palabraSugerida": "palabra lógica principal para completar",
  "explicacion": "explicación breve en español de por qué es o no lógica"
}
`.trim();

        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${encodeURIComponent(apiKeyAgente.trim())}`;

        try {
            const resp = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: controlador.signal,
                body: JSON.stringify({
                    contents: [{ parts: [{ text: promptSistema }] }],
                    generationConfig: {
                        temperature: 0.2,
                        responseMimeType: "application/json"
                    }
                })
            });

            if (!resp.ok) {
                const detalleError = await resp.text();
                throw new Error(`HTTP ${resp.status}: ${detalleError}`);
            }

            const data = await resp.json();
            let textoRespuesta = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
            textoRespuesta = textoRespuesta.replace(/```json|```/gi, "").trim();
            return JSON.parse(textoRespuesta);
        } catch (err) {
            if (err.name === "AbortError") {
                throw new Error("Tiempo de espera agotado (10s) al conectar con la API de Gemini.");
            }
            throw err;
        } finally {
            clearTimeout(temporizador);
        }
    }

    btnRevisar.addEventListener("click", async () => {
        const texto = inputOracion.value.trim();
        listaSugerencias.innerHTML = "";

        if (!texto) {
            resultadoBox.innerHTML = `
                <div class="alert alert-warning small mb-0">
                    Escribe o selecciona una oración incompleta para completarla y verificarla.
                </div>
            `;
            return;
        }

        if (apiKeyAgente) {
            btnRevisar.disabled = true;
            resultadoBox.innerHTML = `
                <div class="alert alert-info small mb-0">
                    Consultando al agente de IA...
                </div>
            `;

            try {
                const analisis = await consultarAgenteConApiKey(texto);
                const tipoAlerta = analisis.esLogica ? "alert-success" : "alert-danger";
                const tituloEstado = analisis.esLogica
                    ? "Completación lógica validada por el agente"
                    : "No es una completación lógica válida";

                resultadoBox.innerHTML = `
                    <div class="alert ${tipoAlerta} small mb-0">
                        <div class="fw-bold mb-1">${tituloEstado}</div>
                        <div><strong>Oración sugerida / corregida:</strong> "${analisis.oracionCorregida || texto}"</div>
                        <div><strong>Palabra lógica clave:</strong> ${analisis.palabraSugerida || "-"}</div>
                        <div class="mt-1 text-dark">${analisis.explicacion || ""}</div>
                    </div>
                `;
            } catch (error) {
                console.error("Detalle error API:", error);
                evaluarLocalmente(texto, error.message);
            } finally {
                btnRevisar.disabled = false;
            }
            return;
        }

        evaluarLocalmente(texto, "");
    });

    function evaluarLocalmente(texto, mensajeErrorApi) {
        const tokens = normalizarTexto(texto).split(/\s+/).filter(Boolean);
        const ultimaPalabraNorm = tokens[tokens.length - 1] || "";
        const reglasCoincidentes = detectarReglasEnOracion(texto);
        const notaRespaldo = mensajeErrorApi
            ? `<div class="text-muted mt-1"><em>Respaldo local activo (${mensajeErrorApi.slice(0, 90)}...)</em></div>`
            : "";

        if (reglasCoincidentes.length > 0) {
            const esperadas = reglasCoincidentes.map((r) => normalizarTexto(r.sugerencia));
            const contieneLogica = tokens.some(
                (t) => esperadas.includes(t) || (diccionarioLogico.has(t) && t !== normalizarTexto(reglasCoincidentes[0].clave))
            );

            if (contieneLogica) {
                resultadoBox.innerHTML = `
                    <div class="alert alert-success small mb-0">
                        <strong>Completación lógica válida (modo local):</strong> "${texto}"
                        ${notaRespaldo}
                    </div>
                `;
            } else {
                const sugerida = reglasCoincidentes[0].sugerencia;
                resultadoBox.innerHTML = `
                    <div class="alert alert-danger small mb-0">
                        <strong>No es la completación lógica esperada para este contexto:</strong> "${texto}".<br>
                        Sugerencia lógica recomendada: <strong>${sugerida}</strong>.
                        ${notaRespaldo}
                    </div>
                `;
            }
            return;
        }

        if (diccionarioLogico.has(ultimaPalabraNorm)) {
            resultadoBox.innerHTML = `
                <div class="alert alert-success small mb-0">
                    <strong>Palabra lógica reconocida (modo local):</strong> "${texto}"
                    ${notaRespaldo}
                </div>
            `;
        } else {
            resultadoBox.innerHTML = `
                <div class="alert alert-warning small mb-0">
                    La palabra "<strong>${tokens[tokens.length - 1]}</strong>" no figura como palabra lógica en el diccionario local.
                    ${notaRespaldo}
                </div>
            `;
        }
    }

    btnLimpiar.addEventListener("click", () => {
        inputOracion.value = "";
        pistaContexto.textContent = "";
        listaSugerencias.innerHTML = "";
        resultadoBox.innerHTML = "";
        contadorChars.textContent = "0 / 80 caracteres";
        estadoPredictivo.textContent = "Biblioteca lista";
        estadoPredictivo.className = "badge text-bg-success";
        inputOracion.focus();
    });
});