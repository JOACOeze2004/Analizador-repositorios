// ============================================================
// Reemplazá en app.js: renderHeader, renderMeta, renderStats,
// renderExtraStats, renderCharts y renderDashboard por esto.
// (renderHealth, renderContributors y renderFunctions quedan igual)
// ============================================================

function setText(id, value) {
    document.getElementById(id).textContent = value
}

function makeChart(key, canvasId, config) {
    if (charts[key]) charts[key].destroy()
    charts[key] = new Chart(document.getElementById(canvasId), config)
}

// ---------- Reset al empezar un análisis nuevo ----------
// Llamalo en analyzeRepo(), justo después de destroyCharts()
function resetDashboard() {
    ['statCommits','statSize','statCpw','statCpm','statContribs',
     'statOpenPRs','statFirstCommit','statLastCommit','statActivityTime',
     'statDaysSilent','issueTime','prTime','repoTitle','scoreNumber','scoreLabel']
        .forEach(id => setText(id, '—'))
    document.getElementById('repoMeta').innerHTML = ''
    document.getElementById('healthList').innerHTML = ''
    document.getElementById('scoreNumber').style.color = ''
}

// ---------- basic_info ----------
function renderBasicInfo(b) {
    setText('repoTitle', b.full_name)
    document.getElementById('repoLink').href = b.url
    setText('statSize', b.size_kb > MB_SIZE
        ? `${(b.size_kb / MB_SIZE).toFixed(1)} MB`
        : `${b.size_kb} KB`)
}

// ---------- tags (usa basic_info + activity + contributors) ----------
// Renderiza lo que haya disponible; se vuelve a llamar cada vez que llega una de las 3.
function renderMeta(partial) {
    const { basic_info: b, activity: a, contributors: c } = partial
    const tags = []

    if (a) {
        tags.push(`<span class="tag ${a.is_active ? 'active' : 'inactive'}">${a.is_active ? '⚡ Activo' : '💤 Inactivo'}</span>`)
    }
    if (b) {
        if (b.license) tags.push(`<span class="tag">📄 ${b.license}</span>`)
        tags.push(`<span class="tag">🍴 ${b.forks} forks</span>`)
        tags.push(`<span class="tag">👁 ${b.watchers} watchers</span>`)
        tags.push(`<span class="tag">⭐ ${b.stars} stars</span>`)
    }
    if (c) {
        tags.push(`<span class="tag">👥 ${c.total} contributors</span>`)
    }
    document.getElementById('repoMeta').innerHTML = tags.join('')
}

// ---------- languages ----------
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

// ---------- activity (stats + 4 gráficos) ----------
function renderActivity(a) {
    setText('statCommits', a.total_commits)
    setText('statCpw', a.commits_per_week_avg)
    setText('statLastCommit', a.last_commit ? new Date(a.last_commit).toLocaleDateString('es-AR') : '—')
    setText('statFirstCommit', a.first_commit ? new Date(a.first_commit).toLocaleDateString('es-AR') : '—')
    setText('statActivityTime', a.activity_time ?? '—')
    setText('statDaysSilent', a.days_since_last_commit ?? '—')

    const monthCount = a.commits_per_month.length
    setText('statCpm', monthCount > 0 ? (a.total_commits / monthCount).toFixed(1) : '—')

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

    const cpm = a.commits_per_month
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

    const hours = a.commits_by_hour
    makeChart('hours', 'chartHours',
        barConfig(Object.keys(hours).map(h => `${h}hs`), Object.values(hours), ACCENT2))

    const wd = a.commits_by_weekday
    makeChart('weekday', 'chartWeekday',
        barConfig(WEEK_DAYS, WEEK_DAYS.map(d => wd[d] || 0), ACCENT))
}

// ---------- issues_prs ----------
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

// ---------- score (llega en "done") ----------
function renderScore(score, label) {
    setText('scoreNumber', `${score}/100`)
    document.getElementById('scoreNumber').style.color = scoreColor(score)
    setText('scoreLabel', label)
}

// ---------- router de secciones ----------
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

// ---------- render completo (solo para respuestas desde caché) ----------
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
