const API = window.location.hostname === 'localhost' ? 'http://localhost:5000': 'https://analizador-repositorios.onrender.com';

const WAIT_TIME = 2000 //en ms
const HIGH_SCORE = 85
const GOOD_SCORE = 70
const REGULAR_SCORE = 50
const MAX_TIMEOUT = 1500 // en ms

const WAITING_MESSAGES = [
    'Conectando con GitHub...',
    'Obteniendo información del repo...',
    'Analizando commits...',
    'Analizando contributors...',
    'Calculando tamaño del repo...',
    'Calculando Commits por mes...',
    'Calculando Commits por semana...',
    'Armando gráfico con lenguajes usados...',
    'Calculando Commits por dia de la semana...',
    'Calculando Commits por hora del dia...',
    'Armando gráfico con contributors...',
    'Calculando salud del repo...',
    'Analizando issues y PRS...',
    'Armando gráfico issues y PRS...',
    'Analizando código...',
    'Analizando longitud de funciones...'
]
const MB_SIZE = 1024
const CHART_SIZE = 10
const CHART_COLOR = '#6b6b80'
const GRID_COLOR = '#1e1e2e'
const ERROR_BOX_ID = 'errorBox'
const WARNING_ICON = '⚠ '
const REPO_INPUT_ID = 'repoInput'
const DASHBOARD_ID = 'dashboard'
const ANALIZEBTN_ID = 'analyzeBtn'
const SPINNER_WRAP_ID = 'spinnerWrap'
const SPINNER_MESSAGE_ID = 'spinnerMsg'
const ERROR_UNKNOWN_MESSAGE = 'Error desconocido'
const STANDARD_ERROR_MESSAGE = 'No se pudo conectar con el servidor. ¿Está corriendo el backend?'
const NONE_DISPLAY_SYLE = 'none'
const FUNC_OK = 'funcOk'
const FUNC_WARN = 'funcWarn'
const FUNC_CRIT = 'funcCrit'
const FUNC_STATUS = '.func-stat'
const CHART_BORDER_RADIOUS = 4
const CHART_BACKGROUND_COLOR = '99'

const WEEK_DAYS = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo']

const ACCENT  = '#e8e8f0'
const ACCENT2 = '#f76f6f'

const ERRORS = {
    404: 'Repositorio no encontrado. Verificá que la URL este bien o que sea público.',
    403: 'Límite de requests a GitHub alcanzado. Esperá unos minutos e intentá de nuevo.',
    502: 'No se pudo conectar con GitHub. Intentá de nuevo en unos segundos.',
    500: 'Error interno al analizar el repositorio.',
}

let charts = {}

function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]))
}

function setText(id, value) {
    document.getElementById(id).textContent = value
}

function scoreColor(score) {
    if (score >= HIGH_SCORE){
        return '#4ecca3'
    }
    if (score >= GOOD_SCORE){
        return '#e8e8f0'
    }
    if (score >= REGULAR_SCORE){
        return '#f7c948'
    } 
    return '#f76f6f'
}

function toggleModal() {
    const overlay = document.getElementById('modalOverlay')
    overlay.classList.toggle('active')
}

document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        document.getElementById('modalOverlay').classList.remove('active')
    }
})

function destroyCharts() {
    Object.values(charts).forEach(c => c.destroy())
    charts = {}
}

function makeChart(key, canvasId, config) {
    if (charts[key]) charts[key].destroy()
    charts[key] = new Chart(document.getElementById(canvasId), config)
}

function chartDefaults() {
    return {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
            x: { ticks: { color: CHART_COLOR, font: { size: CHART_SIZE } }, grid: { color: GRID_COLOR } },
            y: { ticks: { color: CHART_COLOR, font: { size: CHART_SIZE } }, grid: { color: GRID_COLOR } },
        }
    }
}

function showError(msg) {
    const box = document.getElementById(ERROR_BOX_ID)
    box.textContent = WARNING_ICON + msg
    box.style.display = 'block'
}

async function fetchWithRetry(url, options, retries = 2) {
    for (let i = 0; i <= retries; i++) {
        try {
            const res = await fetch(url, options)
            return res
        } catch(e) {
            if (i === retries) throw e
            await new Promise(r => setTimeout(r, MAX_TIMEOUT))
        }
    }
}

function showDashboard() {
    document.getElementById(DASHBOARD_ID).style.display = 'block'
    // spinner más chico mientras el dashboard se va completando
    document.getElementById(SPINNER_WRAP_ID).style.padding = '1rem'
}

function resetDashboard() {
    ['statFiles','statSize','statCpw','statCpm','statContribs',
     'statOpenPRs','statFirstCommit','statLastCommit','statActivityTime',
     'statDaysSilent','issueTime','prTime','repoTitle','scoreNumber','scoreLabel',
     FUNC_OK, FUNC_WARN, FUNC_CRIT]
        .forEach(id => setText(id, '—'))

    document.getElementById('repoMeta').innerHTML = ''
    document.getElementById('healthList').innerHTML = ''
    document.getElementById('funcList').innerHTML = ''
    document.getElementById('scoreNumber').style.color = ''
    document.querySelector('.func-summary').style.display = 'flex'

    // Si la lista de contributors del análisis anterior sigue ahí, volver al canvas
    const list = document.querySelector('.contrib-list')
    if (list) {
        const canvas = document.createElement('canvas')
        canvas.id = 'chartContribs'
        list.replaceWith(canvas)
    }
}

function renderBasicInfo(b) {
    setText('repoTitle', b.full_name)
    document.getElementById('repoLink').href = b.url
    setText('statSize', b.size_kb > MB_SIZE
        ? `${(b.size_kb / MB_SIZE).toFixed(1)} MB`
        : `${b.size_kb} KB`)
    setText('statFiles', b.total_files != null ? b.total_files.toLocaleString('es-AR') : '—')
}

function renderMeta(partial) {
    const { basic_info: b, activity: a, contributors: c } = partial
    const tags = []

    if (a) {
        tags.push(`<span class="tag">🔢 ${a.total_commits.toLocaleString('es-AR')} commits</span>`)
        tags.push(`<span class="tag ${a.is_active ? 'active' : 'inactive'}">${a.is_active ? '⚡ Activo' : '💤 Inactivo'}</span>`)
    }
    if (b) {
        if (b.license) tags.push(`<span class="tag">📄 ${esc(b.license)}</span>`)
        tags.push(`<span class="tag">🍴 ${b.forks} forks</span>`)
        tags.push(`<span class="tag">👁 ${b.watchers} watchers</span>`)
        tags.push(`<span class="tag">⭐ ${b.stars} stars</span>`)
    }
    if (c) {
        tags.push(`<span class="tag">👥 ${c.total} contributors</span>`)
    }
    document.getElementById('repoMeta').innerHTML = tags.join('')
}

function renderLanguages(langs) {
    makeChart('langs', 'chartLangs', {
        type: 'doughnut',
        data: {
            labels: Object.keys(langs),
            datasets: [{
                data: Object.values(langs),
                backgroundColor: ['#e8e8f0','#f76f6f','#f7c948','#4ecca3','#60a5fa','#fb923c']
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { position: 'right', labels: { color: '#e8e8f0', font: { size: 11 } } }
            }
        }
    })
}

function renderActivity(a) {
    setText('statCpw', a.commits_per_week_avg)
    setText('statLastCommit', a.last_commit ? new Date(a.last_commit).toLocaleDateString('es-AR') : '—')
    setText('statFirstCommit', a.first_commit ? new Date(a.first_commit).toLocaleDateString('es-AR') : '—')
    setText('statActivityTime', a.activity_time ?? '—')
    setText('statDaysSilent', a.days_since_last_commit ?? '—')

    const cpm = a.commits_per_month || []
    setText('statCpm', cpm.length > 0 ? (a.total_commits / cpm.length).toFixed(1) : '—')

    const barConfig = (labels, data, color) => ({
        type: 'bar',
        data: {
            labels,
            datasets: [{
                data,
                backgroundColor: color + CHART_BACKGROUND_COLOR,
                borderRadius: CHART_BORDER_RADIOUS
            }]
        },
        options: chartDefaults()
    })

    makeChart('commits', 'chartCommits', {
        type: 'line',
        data: {
            labels: cpm.map(e => e.month),
            datasets: [{
                data: cpm.map(e => e.count),
                borderColor: ACCENT,
                backgroundColor: ACCENT + '22',
                fill: true,
                tension: 0.4,
                pointRadius: 3
            }]
        },
        options: chartDefaults()
    })

    const cpw = a.commits_per_week || []
    makeChart('weeks', 'chartWeeks',
        barConfig(cpw.map(e => e.week), cpw.map(e => e.count), ACCENT))

    const hours = a.commits_by_hour || {}
    makeChart('hours', 'chartHours',
        barConfig(Object.keys(hours).map(h => `${h}hs`), Object.values(hours), ACCENT2))

    const wd = a.commits_by_weekday || {}
    makeChart('weekday', 'chartWeekday',
        barConfig(WEEK_DAYS, WEEK_DAYS.map(d => wd[d] || 0), ACCENT))
}

function renderIssues(ip) {
    const openPRs = ip.prs.open
    setText('statContribs', ip.issues.open || 'No hay')
    setText('statOpenPRs', openPRs > 0 ? openPRs : 'No hay')
    setText('issueTime', ip.issues.avg_close_days ?? 'N/A')
    setText('prTime', ip.prs.avg_merge_days ?? 'N/A')

    makeChart('issues', 'chartIssues', {
        type: 'bar',
        data: {
            labels: ['Issues aun abiertos', 'Issues cerrados', 'PRs aun abiertos', 'PRs cerrados'],
            datasets: [{
                data: [ip.issues.open, ip.issues.closed_sample, ip.prs.open, ip.prs.closed_sample],
                backgroundColor: ['#f76f6f99','#e8e8f099','#f7c94899','#4ecca399'],
                borderRadius: CHART_BORDER_RADIOUS
            }]
        },
        options: chartDefaults()
    })
}

function renderHealth(health) {
    const checks = {
        'README': health.has_readme,
        'Licencia': health.has_license,
        '.gitignore': health.has_gitignore,
        'CONTRIBUTING': health.has_contributing,
        'CHANGELOG': health.has_changelog,
        'Descripción': health.has_description,
        'Topics/Tags': health.has_topics,
    }

    document.getElementById('healthList').innerHTML = Object.entries(checks).map(([label, val]) => `
        <div class="check-item">
            <div class="dot ${val ? 'yes' : 'no'}"></div>
            <span style="color:${val ? 'var(--text)' : 'var(--muted)'}">${label}</span>
            <span style="margin-left:auto;font-size:0.75rem;color:${val ? 'var(--ok)' : 'var(--critical)'}">
                ${val ? '✓' : '✗'}
            </span>
        </div>`).join('')
}

function renderContributors(contributors) {
    const target = document.querySelector('.contrib-list') || document.getElementById('chartContribs')
    if (!target) return

    const top = (contributors.ranking || []).slice(0, 10)
    const contribList = document.createElement('div')
    contribList.className = 'contrib-list'

    contribList.innerHTML = top.map(c => {
        const addFmt = c.additions > 999 ? `+${(c.additions/1000).toFixed(1)}k` : `+${c.additions}`
        const delFmt = c.deletions > 999 ? `-${(c.deletions/1000).toFixed(1)}k` : `-${c.deletions}`
        const user = esc(c.username)
        return `
        <div class="contrib-item" data-tooltip="${c.ownership_pct}% de los commits">
            <a href="https://github.com/${user}" target="_blank" class="contrib-avatar-link">
                <img src="${esc(c.avatar_url)}" alt="${user}" class="contrib-avatar"/>
            </a>
            <div class="contrib-info">
                <a href="https://github.com/${user}" target="_blank" class="contrib-name">${user}</a>
                <div class="contrib-bar-wrap">
                    <div class="contrib-bar" style="width:${c.ownership_pct}%"></div>
                </div>
            </div>
            <div class="contrib-stats">
                <span class="contrib-commits">${c.commits} commits</span>
                <span class="contrib-lines">
                    <span class="contrib-add">${addFmt}</span>
                    <span class="contrib-del">${delFmt}</span>
                </span>
            </div>
        </div>`
    }).join('')

    target.replaceWith(contribList)
}

function renderFunctions(funcs) {
    const summary = document.querySelector('.func-summary')
    const fList = document.getElementById('funcList')

    if (!funcs.supported) {
        summary.style.display = 'none'
        fList.innerHTML = `<p style="color:var(--muted);font-size:0.85rem;margin-top:0.5rem">${esc(funcs.message)}</p>`
        return
    }
    summary.style.display = 'flex'

    const activeFilters = new Set(['warning', 'critical'])

    function renderList() {
        const visible = funcs.functions.filter(f => activeFilters.has(f.status))

        if (visible.length === 0) {
            fList.innerHTML = `<p style="color:var(--muted);font-size:0.85rem;padding:0.5rem 0">
                No hay funciones para mostrar.
            </p>`
            return
        }

        fList.innerHTML = visible.map(f => {
            const inner = `
                <div>
                    <div class="fname">${esc(f.name)}</div>
                    <div class="ffile">${esc(f.file)} · línea ${f.line}</div>
                </div>
                <span class="func-badge ${f.status}">${f.length} líneas</span>`

            if (!funcs.blob_base) {
                return `<div class="func-item">${inner}</div>`
            }
            const end = f.line + f.length - 1
            const href = `${funcs.blob_base}/${encodeURI(f.file)}#L${f.line}-L${end}`
            return `<a class="func-item" href="${esc(href)}" target="_blank" rel="noopener">${inner}</a>`
        }).join('')
    }

    function setupStats() {
        const statEls = {
            ok: document.getElementById(FUNC_OK).closest(FUNC_STATUS),
            warning: document.getElementById(FUNC_WARN).closest(FUNC_STATUS),
            critical: document.getElementById(FUNC_CRIT).closest(FUNC_STATUS),
        }

        setText(FUNC_OK, funcs.summary.ok)
        setText(FUNC_WARN, funcs.summary.warning)
        setText(FUNC_CRIT, funcs.summary.critical)

        Object.entries(statEls).forEach(([status, el]) => {
            el.style.cursor = 'pointer'
            el.style.opacity = activeFilters.has(status) ? '1' : '0.35'
            const fresh = el.cloneNode(true)
            el.parentNode.replaceChild(fresh, el)
            fresh.addEventListener('click', () => {
                if (activeFilters.has(status)) {
                    activeFilters.delete(status)
                    fresh.style.opacity = '0.35'
                } else {
                    activeFilters.add(status)
                    fresh.style.opacity = '1'
                }
                renderList()
            })
        })
    }

    setupStats()
    renderList()
}

function renderScore(score, label) {
    setText('scoreNumber', `${score}/100`)
    document.getElementById('scoreNumber').style.color = scoreColor(score)
    setText('scoreLabel', label)
}

function renderSection(key, partial) {
    switch (key) {
        case 'languages':    renderLanguages(partial.languages); break
        case 'basic_info':   renderBasicInfo(partial.basic_info); renderMeta(partial); break
        case 'health':       renderHealth(partial.health); break
        case 'activity':     renderActivity(partial.activity); renderMeta(partial); break
        case 'contributors': renderContributors(partial.contributors); renderMeta(partial); break
        case 'issues_prs':   renderIssues(partial.issues_prs); break
        case 'functions':    renderFunctions(partial.functions); break
    }
}

function renderDashboard(analysis) {
    const { metrics: m, score } = analysis
    const partial = {
        languages: m.languages,
        basic_info: m.basic_info,
        health: m.health,
        activity: m.activity,
        contributors: m.contributors,
        issues_prs: m.issues_prs,
        functions: m.functions,
    }
    Object.keys(partial).forEach(key => renderSection(key, partial))
    renderScore(score, m.score_label)
    document.getElementById(DASHBOARD_ID).scrollIntoView({ behavior: 'smooth' })
}

async function analyzeRepo() {
    const url = document.getElementById(REPO_INPUT_ID).value.trim()
    if (!url){
        return
    }

    document.getElementById(ERROR_BOX_ID).style.display = NONE_DISPLAY_SYLE
    document.getElementById(DASHBOARD_ID).style.display = NONE_DISPLAY_SYLE
    const spinnerWrap = document.getElementById(SPINNER_WRAP_ID)
    spinnerWrap.style.display = 'block'
    spinnerWrap.style.padding = ''
    document.getElementById(ANALIZEBTN_ID).disabled = true
    destroyCharts()
    resetDashboard()

    let msgIndex = 0
    document.getElementById(SPINNER_MESSAGE_ID).textContent = WAITING_MESSAGES[0]
    const msgInterval = setInterval(() => {
        msgIndex = (msgIndex + 1) % WAITING_MESSAGES.length
        document.getElementById(SPINNER_MESSAGE_ID).textContent = WAITING_MESSAGES[msgIndex]
    }, WAIT_TIME)

    const partial = {}
    let dashboardShown = false

    try {
        await streamAnalysis(url, ({ event, data }) => {
            try {
                if (event === 'section') {
                    partial[data.key] = data.data
                    if (!dashboardShown) {
                        showDashboard()
                        dashboardShown = true
                    }
                    renderSection(data.key, partial)
                } else if (event === 'done') {
                    if (data.source === 'cache') {
                        showDashboard()
                        renderDashboard(data.analysis)
                    } else {
                        renderScore(data.analysis.score, data.analysis.metrics.score_label)
                    }
                } else if (event === 'error') {
                    showError(ERRORS[data.status] || data.message || ERROR_UNKNOWN_MESSAGE)
                }
            } catch (renderError) {
                console.error(`Error renderizando "${event}"`, renderError)
            }
        })
    } catch (e) {
        showError(ERRORS[e.status] || e.message || STANDARD_ERROR_MESSAGE)
    } finally {
        clearInterval(msgInterval)
        spinnerWrap.style.display = NONE_DISPLAY_SYLE
        document.getElementById(ANALIZEBTN_ID).disabled = false
    }
}

async function streamAnalysis(url, onEvent) {
    const res = await fetchWithRetry(`${API}/analyze/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo_url: url })
    })
    if (!res.ok) {
        const data = await res.json()
        throw { status: res.status, message: data.error }
    }
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop()          
        lines.filter(Boolean).forEach(l => onEvent(JSON.parse(l)))
    }
    if (buffer.trim()) onEvent(JSON.parse(buffer))
}

document.getElementById('repoInput').addEventListener('keydown', e => {
    if (e.key === 'Enter'){
        analyzeRepo()
    } 
})

fetch(`${API}/health`).catch(() => {})
