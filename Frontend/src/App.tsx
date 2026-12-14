import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { apiRequest, checkApiHealth, type HealthResponse } from './api'
import './App.css'

type User = { id: number; name: string; email: string; role?: string }
type AuthResponse = { token: string; user: User; message: string }
type AuthMode = 'login' | 'register'
type Task = { code: string; title: string; priority: string; status: string; category: string; owner: string; checklist: string; comments: number; description?: string; dueDate?: string }
type ProjectMember = { name: string; email: string; role: string }

const initialTasks: Task[] = [
  { code: 'GM-101', title: 'Pemetaan skema data migrasi vendor', priority: 'Sedang', status: 'Backlog', category: 'Backend', owner: 'BS', checklist: '2/4', comments: 2 },
  { code: 'GM-103', title: 'Panduan pengguna divisi HR', priority: 'Rendah', status: 'Backlog', category: 'Dokumentasi', owner: 'NK', checklist: '0/3', comments: 1 },
  { code: 'GM-104', title: 'Integrasi SSO corporate LDAP', priority: 'Tinggi', status: 'Dikerjakan', category: 'Keamanan', owner: 'RP', checklist: '3/5', comments: 4 },
  { code: 'GM-102', title: 'Optimasi query laporan keuangan', priority: 'Tinggi', status: 'Dikerjakan', category: 'Database', owner: 'SD', checklist: '2/3', comments: 3 },
  { code: 'GM-105', title: 'Desain antarmuka portal karyawan', priority: 'Sedang', status: 'Review', category: 'UI/UX', owner: 'NK', checklist: '5/5', comments: 0 },
  { code: 'GM-098', title: 'Konfigurasi firewall & VPN perusahaan', priority: 'Selesai', status: 'Selesai', category: 'Infrastruktur', owner: 'BS', checklist: '4/4', comments: 0 },
]

function AdminDashboard({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [section, setSection] = useState('Manajemen Tugas')
  const [activeWorkspace, setActiveWorkspace] = useState(() => localStorage.getItem('gomanagement_active_workspace') || 'GoManagement Corp')
  const [tasks, setTasks] = useState<Task[]>(() => {
    try {
      const saved = localStorage.getItem(`gomanagement_tasks_${activeWorkspace}`) || (activeWorkspace === 'GoManagement Corp' ? localStorage.getItem('gomanagement_tasks') : null)
      return saved ? JSON.parse(saved) as Task[] : initialTasks
    } catch {
      return initialTasks
    }
  })
  const [query, setQuery] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('Semua Prioritas')
  const [statusFilter, setStatusFilter] = useState('Semua Status')
  const [editing, setEditing] = useState<Task | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [draggedCode, setDraggedCode] = useState('')
  const [view, setView] = useState<'Papan' | 'Tabel'>('Papan')
  const [workspaceOpen, setWorkspaceOpen] = useState(false)
  const [workspaceModal, setWorkspaceModal] = useState(false)
  const [workspaces, setWorkspaces] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('gomanagement_workspaces') || '["GoManagement Corp"]') as string[]
    } catch {
      return ['GoManagement Corp']
    }
  })
  const [activeProject, setActiveProject] = useState('Implementasi ERP Q4')
  const [showMembers, setShowMembers] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [notificationsRead, setNotificationsRead] = useState(false)
  const [teamMembers, setTeamMembers] = useState<ProjectMember[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('gomanagement_project_members') || 'null') as ProjectMember[] | null ?? [
        { name: 'Raka Pratama', email: 'raka@gomanagement.local', role: 'Project Manager' },
        { name: 'Sinta Dewi', email: 'sinta@gomanagement.local', role: 'Backend Developer' },
        { name: 'Bima Saputra', email: 'bima@gomanagement.local', role: 'Infrastructure' },
        { name: 'Nadia Kusuma', email: 'nadia@gomanagement.local', role: 'UI/UX Designer' },
      ]
    } catch {
      return []
    }
  })

  const adminNav = [
    { label: 'Ringkasan', icon: '⌂' },
    { label: 'Manajemen Tugas', icon: '▤' },
    { label: 'Proyek', icon: '▰' },
    { label: 'Kalender & Jadwal', icon: '▦' },
    { label: 'Anggota Tim', icon: '♙' },
    { label: 'Laporan & Analitik', icon: '▥' },
    { label: 'Pengaturan', icon: '⚙' },
  ]

  const projects = [
    { name: 'Implementasi ERP Q4', color: 'project-blue' },
    { name: 'Migrasi Cloud Infrastruktur', color: 'project-green' },
    { name: 'Portal Karyawan v2.4', color: 'project-orange' },
    { name: 'Audit Keamanan ISO 27001', color: 'project-gray' },
  ]

  const columns = ['Backlog', 'Dikerjakan', 'Review', 'Selesai']

  const visibleTasks = tasks.filter((task) =>
    `${task.code} ${task.title} ${task.owner} ${task.category}`.toLowerCase().includes(query.toLowerCase()) &&
    (priorityFilter === 'Semua Prioritas' || task.priority === priorityFilter) &&
    (statusFilter === 'Semua Status' || task.status === statusFilter)
  )

  const notificationItems = [
    ...tasks.filter((task) => task.priority === 'Tinggi' && task.status !== 'Selesai').slice(0, 2).map((task) => ({
      title: 'Tugas berprioritas tinggi',
      detail: `${task.code} · ${task.title}`,
    })),
    ...tasks.filter((task) => task.status === 'Review').slice(0, 1).map((task) => ({
      title: 'Tugas menunggu review',
      detail: `${task.code} · ${task.title}`,
    })),
  ]

  function saveTasks(next: Task[]) {
    setTasks(next)
    localStorage.setItem(`gomanagement_tasks_${activeWorkspace}`, JSON.stringify(next))
  }

  function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)

    const task: Task = {
      code: editing?.code ?? `GM-${String(Date.now()).slice(-5)}`,
      title: String(data.get('title')).trim(),
      description: String(data.get('description')).trim(),
      priority: String(data.get('priority')),
      status: String(data.get('status')),
      category: String(data.get('category')).trim() || 'Umum',
      owner: String(data.get('owner')),
      checklist: `${data.get('done')}/${data.get('total')}`,
      comments: editing?.comments ?? 0,
      dueDate: String(data.get('dueDate')),
    }

    saveTasks(editing
      ? tasks.map((item) => item.code === editing.code ? task : item)
      : [...tasks, task]
    )

    setShowForm(false)
    setEditing(null)
  }

  function openNewTask(status = 'Backlog') {
    setEditing({
      code: '',
      title: '',
      priority: 'Sedang',
      status,
      category: '',
      owner: 'RP',
      checklist: '0/0',
      comments: 0,
    })
    setShowForm(true)
  }

  function moveTask(code: string, status: string) {
    saveTasks(tasks.map((task) => task.code === code ? { ...task, status } : task))
  }

  function removeTask(code: string) {
    if (window.confirm('Hapus tugas ini?')) {
      saveTasks(tasks.filter((task) => task.code !== code))
      setShowForm(false)
      setEditing(null)
    }
  }

  function chooseWorkspace(name: string) {
    const saved = localStorage.getItem(`gomanagement_tasks_${name}`) ||
      (name === 'GoManagement Corp' ? localStorage.getItem('gomanagement_tasks') : null)

    setTasks(saved ? JSON.parse(saved) as Task[] : [])
    setActiveWorkspace(name)
    localStorage.setItem('gomanagement_active_workspace', name)
    setWorkspaceOpen(false)
  }

  function addWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('workspace')).trim()

    if (!name) return

    const next = [...workspaces, name]
    setWorkspaces(next)
    localStorage.setItem('gomanagement_workspaces', JSON.stringify(next))
    chooseWorkspace(name)
    setWorkspaceModal(false)
  }

  function addProjectMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)

    const member = {
      name: String(data.get('name')).trim(),
      email: String(data.get('email')).trim(),
      role: String(data.get('role')),
    }

    const next = [...teamMembers, member]
    setTeamMembers(next)
    localStorage.setItem('gomanagement_project_members', JSON.stringify(next))
    event.currentTarget.reset()
  }

  const isTaskPage = section === 'Manajemen Tugas'
  const isSummaryPage = section === 'Ringkasan'

  const completedTasks = tasks.filter((task) => task.status === 'Selesai').length
  const activeTasks = tasks.filter((task) => task.status !== 'Selesai').length
  const today = new Date().toISOString().slice(0, 10)

  const overdueTasks = tasks.filter((task) =>
    task.dueDate && task.dueDate < today && task.status !== 'Selesai'
  )

  const statusSummary = columns.map((status) => ({
    status,
    count: tasks.filter((task) => task.status === status).length,
  }))

  const summaryTasks = [...tasks]
    .sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'))
    .slice(0, 5)

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <a className="admin-brand" href="#dashboard">
          <img className="admin-brand-logo" src="/gomanagement-symbol.png" alt="" />
          <span>GoManagement<small>ADMIN CONSOLE</small></span>
        </a>

        <div className="workspace-picker-wrap">
          <button
            className={`workspace-card ${workspaceOpen ? 'workspace-open' : ''}`}
            aria-label={`Pilih workspace, saat ini ${activeWorkspace}`}
            aria-expanded={workspaceOpen}
            onClick={() => setWorkspaceOpen(!workspaceOpen)}
          >
            <span className="workspace-copy">
              <b>{activeWorkspace}</b>
              <small>{workspaces.length === 1 ? 'Workspace perusahaan' : `${workspaces.length} workspace`}</small>
            </span>
            <span className="chevron">⌃<br />⌄</span>
          </button>

          {workspaceOpen && (
            <div className="workspace-menu">
              <p>WORKSPACE ANDA</p>
              {workspaces.map((workspace) => (
                <button
                  key={workspace}
                  className={workspace === activeWorkspace ? 'workspace-option current' : 'workspace-option'}
                  onClick={() => chooseWorkspace(workspace)}
                >
                  <span>{workspace}</span>
                  {workspace === activeWorkspace && <b>✓</b>}
                </button>
              ))}
              <button
                className="workspace-create"
                onClick={() => {
                  setWorkspaceOpen(false)
                  setWorkspaceModal(true)
                }}
              >
                ＋ Buat workspace baru
              </button>
            </div>
          )}
        </div>

        <p className="nav-caption admin-nav-caption">MENU ADMIN</p>

        <nav className="admin-nav image-nav" aria-label="Navigasi admin">
          {adminNav.map((item) => (
            <button
              key={item.label}
              className={section === item.label ? 'active' : ''}
              onClick={() => setSection(item.label)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
              {item.label === 'Manajemen Tugas' && <span className="nav-count">{tasks.length}</span>}
            </button>
          ))}
        </nav>

        <div className="project-list-section">
          <div className="project-list-heading">
            <p>DAFTAR PROYEK</p>
            <span>{projects.length}</span>
          </div>

          <div className="sidebar-project-list">
            {projects.map((project) => (
              <button
                key={project.name}
                className={`sidebar-project ${activeProject === project.name ? 'selected' : ''}`}
                onClick={() => {
                  setActiveProject(project.name)
                  setSection('Proyek')
                }}
              >
                <i className={project.color} />
                <span>{project.name}</span>
              </button>
            ))}
          </div>
        </div>

        <button
          className="project-members-card"
          onClick={() => setShowMembers(true)}
          aria-label="Lihat dan kelola anggota proyek"
        >
          <svg className="members-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="9" cy="8" r="3.5" />
            <path d="M2.5 20v-1.5A4.5 4.5 0 0 1 7 14h4a4.5 4.5 0 0 1 4.5 4.5V20M16 4.8a3.5 3.5 0 0 1 0 6.5M17 14h1a4 4 0 0 1 4 4v2" />
          </svg>
          <span>
            <b>Anggota Proyek</b>
            <small>{teamMembers.length} anggota terdaftar</small>
          </span>
        </button>

        <div className="sidebar-bottom">
          <button className="sidebar-user" onClick={onLogout}>
            <span className="avatar">{(user.name || 'AD').slice(0, 2).toUpperCase()}</span>
            <span>
              <b>{user.name || 'Admin'}</b>
              <small>Administrator</small>
            </span>
            <span className="logout-icon">↗</span>
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div className="breadcrumb">
            Workspace <span>/</span> <b>{section}</b>
          </div>

          <div className="top-actions">
            <label className="search-box">
              <span>⌕</span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari tugas, proyek, atau anggota..."
              />
            </label>

            <div className="notification-wrap">
              <button
                className="icon-button"
                aria-label="Notifikasi"
                aria-expanded={showNotifications}
                onClick={() => setShowNotifications(!showNotifications)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                  <path d="M10 21h4" />
                </svg>
                {!notificationsRead && notificationItems.length > 0 && <i />}
              </button>

              {showNotifications && (
                <section className="notification-popover">
                  <header>
                    <div>
                      <b>Notifikasi</b>
                      <small>{notificationItems.length} pemberitahuan</small>
                    </div>
                    <button onClick={() => setNotificationsRead(true)} disabled={notificationsRead}>
                      Tandai dibaca
                    </button>
                  </header>

                  {notificationItems.length > 0 ? (
                    <div className="notification-list">
                      {notificationItems.map((item, index) => (
                        <article
                          className={notificationsRead ? 'notification-item read' : 'notification-item'}
                          key={`${item.title}-${item.detail}`}
                        >
                          <span className={`notification-dot notification-dot-${index % 2}`} />
                          <div>
                            <b>{item.title}</b>
                            <p>{item.detail}</p>
                            <small>{index === 0 ? 'Perlu perhatian' : 'Aktivitas proyek'}</small>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="notification-empty">Belum ada notifikasi untuk tugas saat ini.</p>
                  )}

                  <button
                    className="notification-footer"
                    onClick={() => {
                      setSection('Manajemen Tugas')
                      setShowNotifications(false)
                    }}
                  >
                    Buka Manajemen Tugas →
                  </button>
                </section>
              )}
            </div>

            <span className="top-divider" />

            <button className="profile-chip" onClick={onLogout}>
              <span className="avatar">{(user.name || 'AD').slice(0, 2).toUpperCase()}</span>
              <span>
                <b>{user.name || 'Admin'}</b>
                <small>Administrator</small>
              </span>
              <span>⌄</span>
            </button>
          </div>
        </header>

        <div className="admin-content">
          {isSummaryPage ? (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">ADMINISTRASI WORKSPACE</p>
                  <h1>Ringkasan Workspace</h1>
                  <p className="page-subtitle">
                    Pantau progres tugas dan aktivitas {activeWorkspace} dari satu tempat.
                  </p>
                </div>
                <button className="admin-primary" onClick={() => setSection('Manajemen Tugas')}>
                  Buka Manajemen Tugas
                </button>
              </div>

              <section className="stats-grid summary-stats" aria-label="Ringkasan workspace">
                <article className="stat-card">
                  <span className="stat-icon blue">▤</span>
                  <div>
                    <small>Total Tugas</small>
                    <strong>{tasks.length}</strong>
                    <span className="stat-note neutral">Di seluruh status</span>
                  </div>
                </article>

                <article className="stat-card">
                  <span className="stat-icon amber">◷</span>
                  <div>
                    <small>Sedang Berjalan</small>
                    <strong>{activeTasks}</strong>
                    <span className="stat-note neutral">Belum selesai</span>
                  </div>
                </article>

                <article className="stat-card">
                  <span className="stat-icon green">✓</span>
                  <div>
                    <small>Tugas Selesai</small>
                    <strong>{completedTasks}</strong>
                    <span className="stat-note neutral">
                      {tasks.length ? `${Math.round(completedTasks / tasks.length * 100)}% dari total tugas` : 'Belum ada tugas'}
                    </span>
                  </div>
                </article>

                <article className="stat-card">
                  <span className="stat-icon violet">▣</span>
                  <div>
                    <small>Proyek Aktif</small>
                    <strong>1</strong>
                    <span className="stat-note neutral">{activeProject}</span>
                  </div>
                </article>
              </section>

              <section className="project-banner summary-project-banner">
                <div className="project-mark">
                  {activeProject.split(' ').slice(0, 2).map(word => word[0]).join('')}
                </div>

                <div className="project-info">
                  <div className="project-title-row">
                    <h2>{activeProject}</h2>
                    <span className="status-pill">Aktif · Sprint 14</span>
                  </div>

                  <div className="project-meta">
                    <span>Ringkasan progres proyek</span>
                    <span className="member-stack">
                      <i>RP</i>
                      <i>SD</i>
                      <i>BS</i>
                      <i>+9</i>
                    </span>
                    <span>12 anggota</span>
                  </div>
                </div>

                <div className="project-progress">
                  <div>
                    <span>Progres tugas</span>
                    <b>{tasks.length ? Math.round(completedTasks / tasks.length * 100) : 0}%</b>
                  </div>
                  <div className="progress-track">
                    <i style={{ width: `${tasks.length ? Math.round(completedTasks / tasks.length * 100) : 0}%` }} />
                  </div>
                </div>

                <button className="outline-button" onClick={() => setSection('Manajemen Tugas')}>
                  Lihat Tugas
                </button>
              </section>

              <div className="summary-panels">
                <section className="summary-panel">
                  <header className="summary-panel-heading">
                    <div>
                      <h2>Progres Tugas</h2>
                      <p>Distribusi pekerjaan berdasarkan status</p>
                    </div>
                    <button className="table-action" onClick={() => setSection('Manajemen Tugas')}>
                      Lihat papan
                    </button>
                  </header>

                  <div className="summary-status-list">
                    {statusSummary.map((item, index) => (
                      <div className="summary-status-row" key={item.status}>
                        <div className="summary-status-label">
                          <span className={`column-dot dot-${index}`} />
                          <b>{item.status}</b>
                          <span>{item.count}</span>
                        </div>
                        <div className="summary-track">
                          <i
                            className={`summary-fill fill-${index}`}
                            style={{ width: `${tasks.length ? item.count / tasks.length * 100 : 0}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="summary-panel">
                  <header className="summary-panel-heading">
                    <div>
                      <h2>Perlu Perhatian</h2>
                      <p>Tugas yang perlu ditindaklanjuti</p>
                    </div>
                  </header>

                  <div className="summary-attention">
                    <div className="attention-item">
                      <span className="attention-marker red" />
                      <div>
                        <b>Tugas terlambat</b>
                        <small>Lewat tenggat dan belum selesai</small>
                      </div>
                      <strong>{overdueTasks.length}</strong>
                    </div>

                    <div className="attention-item">
                      <span className="attention-marker orange" />
                      <div>
                        <b>Prioritas tinggi</b>
                        <small>Masih dalam proses pengerjaan</small>
                      </div>
                      <strong>{tasks.filter(task => task.priority === 'Tinggi' && task.status !== 'Selesai').length}</strong>
                    </div>

                    <div className="attention-item">
                      <span className="attention-marker blue" />
                      <div>
                        <b>Menunggu review</b>
                        <small>Siap diperiksa oleh tim</small>
                      </div>
                      <strong>{tasks.filter(task => task.status === 'Review').length}</strong>
                    </div>
                  </div>
                </section>
              </div>

              <section className="summary-panel summary-recent">
                <header className="summary-panel-heading">
                  <div>
                    <h2>Tugas Workspace</h2>
                    <p>Daftar tugas dengan tenggat terdekat</p>
                  </div>
                  <button className="table-action" onClick={() => setSection('Manajemen Tugas')}>
                    Lihat semua
                  </button>
                </header>

                {summaryTasks.length ? (
                  <div className="summary-task-list">
                    {summaryTasks.map(task => (
                      <button
                        className="summary-task-row"
                        key={task.code}
                        onClick={() => {
                          setSection('Manajemen Tugas')
                          setQuery(task.code)
                        }}
                      >
                        <span className="summary-task-code">{task.code}</span>
                        <b>{task.title}</b>
                        <span className={`priority priority-${task.priority.toLowerCase()}`}>{task.priority}</span>
                        <span className={`summary-task-status status-${task.status.toLowerCase()}`}>{task.status}</span>
                        <small>{task.dueDate || 'Belum ada tenggat'}</small>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="empty-state">Belum ada tugas pada workspace ini.</p>
                )}
              </section>
            </>
          ) : !isTaskPage ? (
            <section className="not-ready-page">
              <div className="not-ready-icon">404</div>
              <p className="eyebrow">HALAMAN BELUM TERSEDIA</p>
              <h1>{section === 'Proyek' ? activeProject : section}</h1>
              <p>Form {section.toLowerCase()} masih dalam proses pembuatan.</p>
              <button className="admin-primary" onClick={() => setSection('Manajemen Tugas')}>
                Kembali ke Manajemen Tugas
              </button>
            </section>
          ) : (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">ADMINISTRASI WORKSPACE</p>
                  <h1>Manajemen Tugas & Proyek</h1>
                  <p className="page-subtitle">
                    Kelola tugas tim, prioritas, penanggung jawab, dan progres proyek.
                  </p>
                </div>
                <button className="admin-primary" onClick={() => openNewTask()}>
                  <span>＋</span> Buat Tugas
                </button>
              </div>

              <section className="stats-grid" aria-label="Ringkasan tugas">
                <article className="stat-card">
                  <span className="stat-icon blue">▤</span>
                  <div>
                    <small>Total Tugas</small>
                    <strong>{tasks.length}</strong>
                    <span className="stat-note neutral">Dalam proyek aktif</span>
                  </div>
                  <span className="sparkline">⌁</span>
                </article>

                <article className="stat-card">
                  <span className="stat-icon amber">◷</span>
                  <div>
                    <small>Sedang Dikerjakan</small>
                    <strong>{tasks.filter(t => t.status === 'Dikerjakan').length}</strong>
                    <span className="stat-note neutral">Dalam progres tim</span>
                  </div>
                </article>

                <article className="stat-card">
                  <span className="stat-icon green">✓</span>
                  <div>
                    <small>Tugas Selesai</small>
                    <strong>{tasks.filter(t => t.status === 'Selesai').length}</strong>
                    <span className="stat-note neutral">Progres selesai</span>
                  </div>
                </article>

                <article className="stat-card">
                  <span className="stat-icon violet">▣</span>
                  <div>
                    <small>Proyek Aktif</small>
                    <strong>1</strong>
                    <span className="stat-note neutral">12 anggota terlibat</span>
                  </div>
                </article>
              </section>

              <section className="project-banner">
                <div className="project-mark">
                  {activeProject.split(' ').slice(0, 2).map(word => word[0]).join('')}
                </div>

                <div className="project-info">
                  <div className="project-title-row">
                    <h2>{activeProject}</h2>
                    <span className="status-pill">● Aktif · Sprint 14</span>
                  </div>
                  <div className="project-meta">
                    <span>Proyek prioritas perusahaan</span>
                    <span className="member-stack">
                      <i>RP</i>
                      <i>SD</i>
                      <i>BS</i>
                      <i>+9</i>
                    </span>
                    <span>12 anggota</span>
                  </div>
                </div>

                <div className="project-progress">
                  <div>
                    <span>Progres proyek</span>
                    <b>67%</b>
                  </div>
                  <div className="progress-track"><i /></div>
                </div>

                <button className="outline-button" onClick={() => setSection('Proyek')}>
                  Lihat Proyek →
                </button>
              </section>

              <div className="board-toolbar">
                <div>
                  <h2>Papan Tugas</h2>
                  <p>Daftar pekerjaan pada proyek Implementasi ERP Q4</p>
                </div>

                <div className="board-controls">
                  <select aria-label="Filter prioritas" value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)}>
                    <option>Semua Prioritas</option>
                    <option>Tinggi</option>
                    <option>Sedang</option>
                    <option>Rendah</option>
                    <option>Selesai</option>
                  </select>

                  <select aria-label="Filter status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                    <option>Semua Status</option>
                    {columns.map(col => <option key={col}>{col}</option>)}
                  </select>

                  <div className="view-toggle">
                    <button className={view === 'Papan' ? 'selected' : ''} onClick={() => setView('Papan')}>▥ Papan</button>
                    <button className={view === 'Tabel' ? 'selected' : ''} onClick={() => setView('Tabel')}>▤ Tabel</button>
                  </div>

                  <button className="add-task-button" onClick={() => openNewTask()}>
                    ＋ Tambah Tugas
                  </button>
                </div>
              </div>

              {view === 'Papan' ? (
                <div className="kanban-board">
                  {columns.map((column, idx) => (
                    <section
                      className="kanban-column"
                      key={column}
                      onDragOver={e => e.preventDefault()}
                      onDrop={() => {
                        if (draggedCode) moveTask(draggedCode, column)
                        setDraggedCode('')
                      }}
                    >
                      <header>
                        <span className={`column-dot dot-${idx}`} />
                        <h3>{column}</h3>
                        <span className="column-count">
                          {visibleTasks.filter(t => t.status === column).length}
                        </span>
                      </header>

                      <div className="task-list">
                        {visibleTasks.filter(t => t.status === column).map(task => (
                          <article
                            className="task-card"
                            key={task.code}
                            draggable
                            onDragStart={() => setDraggedCode(task.code)}
                            onClick={() => {
                              setEditing(task)
                              setShowForm(true)
                            }}
                          >
                            <div className="task-card-top">
                              <span className="task-code">{task.code}</span>
                              <span className={`priority priority-${task.priority.toLowerCase()}`}>{task.priority}</span>
                            </div>
                            <h4>{task.title}</h4>
                            <span className="category-tag">{task.category}</span>
                            <div className="task-card-footer">
                              <span>☑ {task.checklist}</span>
                              <span>▱ {task.comments}</span>
                              <span className="avatar task-owner">{task.owner}</span>
                            </div>
                          </article>
                        ))}
                      </div>

                      <button className="quick-add" onClick={() => openNewTask(column)}>
                        ＋ Tambah tugas
                      </button>
                    </section>
                  ))}
                </div>
              ) : (
                <div className="task-table-wrap">
                  <table className="task-table">
                    <thead>
                      <tr>
                        <th>KODE / TUGAS</th>
                        <th>PROYEK</th>
                        <th>PRIORITAS</th>
                        <th>STATUS</th>
                        <th>PEMILIK</th>
                        <th>TENGGAT</th>
                        <th>AKSI</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleTasks.map(task => (
                        <tr key={task.code}>
                          <td>
                            <small>{task.code}</small>
                            <b>{task.title}</b>
                          </td>
                          <td>Implementasi ERP Q4</td>
                          <td><span className={`priority priority-${task.priority.toLowerCase()}`}>{task.priority}</span></td>
                          <td>
                            <select
                              aria-label={`Status ${task.code}`}
                              value={task.status}
                              onChange={e => moveTask(task.code, e.target.value)}
                            >
                              {columns.map(col => <option key={col}>{col}</option>)}
                            </select>
                          </td>
                          <td><span className="avatar task-owner">{task.owner}</span></td>
                          <td>{task.dueDate || '—'}</td>
                          <td>
                            <button className="table-action" onClick={() => {
                              setEditing(task)
                              setShowForm(true)
                            }}>Ubah</button>
                            <button className="table-action danger" onClick={() => removeTask(task.code)}>Hapus</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {visibleTasks.length === 0 && <p className="empty-state">Tidak ada tugas yang cocok dengan filter.</p>}
                </div>
              )}

              <div className="admin-footer">
                <span>Menampilkan {visibleTasks.length} tugas dalam proyek ini</span>
                <button onClick={() => setSection('Laporan & Analitik')}>Lihat laporan lengkap →</button>
              </div>
            </>
          )}
        </div>

        {showForm && editing && (
          <div
            className="modal-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setShowForm(false)
                setEditing(null)
              }
            }}
          >
            <form className="task-modal task-editor" onSubmit={saveTask}>
              <button type="button" className="modal-close" onClick={() => {
                setShowForm(false)
                setEditing(null)
              }}>×</button>

              <p className="eyebrow">PROYEK IMPLEMENTASI ERP Q4</p>
              <h2>{editing.code ? 'Ubah tugas' : 'Buat tugas baru'}</h2>

              <label>
                Nama tugas
                <input autoFocus name="title" required defaultValue={editing.title} placeholder="Contoh: Rancang alur persetujuan" />
              </label>

              <label>
                Deskripsi
                <textarea name="description" rows={3} defaultValue={editing.description} placeholder="Jelaskan detail tugas..." />
              </label>

              <div className="modal-fields">
                <label>Status
                  <select name="status" defaultValue={editing.status}>
                    {columns.map(col => <option key={col}>{col}</option>)}
                  </select>
                </label>
                <label>Prioritas
                  <select name="priority" defaultValue={editing.priority}>
                    {['Tinggi', 'Sedang', 'Rendah'].map(p => <option key={p}>{p}</option>)}
                  </select>
                </label>
              </div>

              <div className="modal-fields">
                <label>Kategori
                  <input name="category" defaultValue={editing.category} placeholder="Backend, UI/UX..." />
                </label>
                <label>Penanggung jawab
                  <select name="owner" defaultValue={editing.owner}>
                    {['RP', 'SD', 'BS', 'NK'].map(person => <option key={person} value={person}>{person}</option>)}
                  </select>
                </label>
              </div>

              <div className="modal-fields">
                <label>Checklist selesai
                  <input type="number" name="done" min="0" defaultValue={Number(editing.checklist.split('/')[0])} />
                </label>
                <label>Total checklist
                  <input type="number" name="total" min="0" defaultValue={Number(editing.checklist.split('/')[1])} />
                </label>
              </div>

              <label>Tenggat
                <input type="date" name="dueDate" defaultValue={editing.dueDate} />
              </label>

              <div className="modal-actions">
                {editing.code && (
                  <button type="button" className="delete-task-button" onClick={() => removeTask(editing.code)}>
                    Hapus Tugas
                  </button>
                )}
                <button type="button" className="outline-button" onClick={() => {
                  setShowForm(false)
                  setEditing(null)
                }}>Batal</button>
                <button className="admin-primary" type="submit">Simpan Tugas</button>
              </div>
            </form>
          </div>
        )}

        {workspaceModal && (
          <div className="modal-backdrop" onMouseDown={event => {
            if (event.target === event.currentTarget) setWorkspaceModal(false)
          }}>
            <form className="task-modal workspace-modal" onSubmit={addWorkspace}>
              <button type="button" className="modal-close" onClick={() => setWorkspaceModal(false)}>×</button>
              <p className="eyebrow">WORKSPACE ADMIN</p>
              <h2>Buat workspace</h2>
              <p className="workspace-modal-copy">Workspace baru akan ditambahkan ke daftar pemilih di sidebar.</p>
              <label>Nama workspace
                <input autoFocus name="workspace" required minLength={2} placeholder="Contoh: GoManagement Indonesia" />
              </label>
              <div className="modal-actions">
                <button type="button" className="outline-button" onClick={() => setWorkspaceModal(false)}>Batal</button>
                <button className="admin-primary" type="submit">Buat Workspace</button>
              </div>
            </form>
          </div>
        )}

        {showMembers && (
          <div className="modal-backdrop" onMouseDown={event => {
            if (event.target === event.currentTarget) setShowMembers(false)
          }}>
            <section className="task-modal members-modal">
              <button type="button" className="modal-close" onClick={() => setShowMembers(false)}>×</button>
              <p className="eyebrow">{activeProject.toUpperCase()}</p>
              <h2>Anggota Proyek</h2>
              <p className="workspace-modal-copy">Kelola anggota yang terlibat di proyek ini.</p>

              <div className="members-list">
                {teamMembers.map(member => (
                  <article className="member-row" key={member.email}>
                    <span className="avatar">
                      {member.name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()}
                    </span>
                    <span className="member-details">
                      <b>{member.name}</b>
                      <small>{member.email}</small>
                    </span>
                    <span className="member-role">{member.role}</span>
                  </article>
                ))}
                {teamMembers.length === 0 && (
                  <p className="empty-state">Belum ada anggota. Tambahkan anggota melalui form di bawah.</p>
                )}
              </div>

              <form className="add-member-form" onSubmit={addProjectMember}>
                <h3>Tambah anggota</h3>
                <div className="modal-fields">
                  <label>Nama
                    <input name="name" required placeholder="Nama anggota" />
                  </label>
                  <label>Email
                    <input name="email" type="email" required placeholder="nama@perusahaan.com" />
                  </label>
                </div>
                <label>Peran
                  <select name="role">
                    <option>Anggota</option>
                    <option>Project Manager</option>
                    <option>Developer</option>
                    <option>Designer</option>
                    <option>Reviewer</option>
                  </select>
                </label>
                <div className="modal-actions">
                  <button className="admin-primary" type="submit">＋ Tambahkan</button>
                </div>
              </form>
            </section>
          </div>
        )}
      </main>
    </div>
  )
}

function Icon({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

const features = [
  {
    title: 'Workspace & Proyek',
    description: 'Kelola proyek tiap departemen dengan kontrol peran anggota yang jelas.',
    icon: <><circle cx="12" cy="5" r="2.2" /><circle cx="6" cy="17" r="2.2" /><circle cx="18" cy="17" r="2.2" /><path d="m10.8 7-3.6 8m6-8 3.6 8M8.2 17h7.6" /></>,
  },
  {
    title: 'Tugas, Checklist & Audit',
    description: 'Atur tugas dengan prioritas, lampiran, komentar, dan riwayat aktivitas.',
    icon: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M9 3v18m5-13h3m-3 4h3m-3 4h3" /></>,
  },
  {
    title: 'Jadwal Kalender & Deadline',
    description: 'Pantau rapat, jadwal sprint, dan tenggat dalam satu kalender.',
    icon: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18m-13 4h2m3 0h2m-7 4h2" /></>,
  },
  {
    title: 'Pencatatan Waktu Kerja',
    description: 'Catat durasi pengerjaan tugas dengan timer atau log manual.',
    icon: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 1.5M9 2h6m-3 0v3" /></>,
  },
]

function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [remember, setRemember] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    void checkApiHealth().then(setHealth).catch(() => setHealth(null))

    const token = localStorage.getItem('auth_token') ?? sessionStorage.getItem('auth_token')

    if (token) {
      void apiRequest<{ claims: { user_id?: number } }>('/profile')
        .then((profile) => setUser({
          id: profile.claims.user_id ?? 0,
          name: 'Pengguna GoManagement',
          email: '',
        }))
        .catch(() => {
          localStorage.removeItem('auth_token')
          sessionStorage.removeItem('auth_token')
        })
    }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError('')
    setNotice('')

    try {
      if (mode === 'register') {
        await apiRequest<{ message: string }>('/register', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            password,
          }),
        })

        setMode('login')
        setPassword('')
        setNotice('Akun berhasil dibuat. Silakan masuk dengan akun Anda.')
        return
      }

      const result = await apiRequest<AuthResponse>('/login', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      })

      localStorage.removeItem('auth_token')
      sessionStorage.removeItem('auth_token')
      ;(remember ? localStorage : sessionStorage).setItem('auth_token', result.token)

      setUser(result.user)
      setPassword('')
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Terjadi kesalahan. Coba lagi.')
    } finally {
      setLoading(false)
    }
  }

  function logout() {
    localStorage.removeItem('auth_token')
    sessionStorage.removeItem('auth_token')
    setUser(null)
    setNotice('Anda sudah keluar dari akun.')
  }

  if (user) return <AdminDashboard user={user} onLogout={logout} />

  return (
    <div className="site-shell">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="GoManagement beranda">
          <img className="brand-logo" src="/gomanagement-symbol.png" alt="Logo GoManagement" />
        </a>
        <div className="topbar-links">
          <span className="system-status">
            <i className={health ? 'online-dot' : 'offline-dot'} />
            Status Sistem: {health ? 'Normal' : 'Tidak tersambung'}
          </span>
          <a href="mailto:support@gomanagement.local">Pusat Bantuan</a>
        </div>
      </header>

      <main id="home" className="main-content">
        <section className="intro-column">
          <div className="intro-copy">
            <div className="portal-tag">
              <Icon>
                <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
                <path d="m9 12 2 2 4-4" />
              </Icon>
              Portal Internal GoManagement
            </div>
            <h1>Manajemen Workspace &amp; Proyek Terpadu</h1>
            <p className="intro-description">
              Satu sistem perusahaan untuk mengelola ruang kerja lintas divisi, menugaskan pekerjaan tim,
              memantau jadwal kalender, serta mencatat durasi kerja secara akurat.
            </p>
          </div>

          <div className="feature-grid">
            {features.map((feature) => (
              <article className="feature-card" key={feature.title}>
                <div className="feature-icon"><Icon>{feature.icon}</Icon></div>
                <div>
                  <h2>{feature.title}</h2>
                  <p>{feature.description}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <aside className="auth-card" aria-label="Autentikasi GoManagement">
          <>
            <div className="auth-heading">
              <p className="auth-kicker">
                {mode === 'login' ? 'Akses Workspace' : 'Mulai menggunakan GoManagement'}
              </p>
              <h2>{mode === 'login' ? 'Masuk ke Workspace' : 'Daftar Akun'}</h2>
              <p className="auth-subtitle">
                {mode === 'login'
                  ? 'Gunakan kredensial akun Anda untuk melanjutkan.'
                  : 'Buat akun untuk mulai mengelola pekerjaan tim Anda.'}
              </p>
            </div>

            <form className="auth-form" onSubmit={handleSubmit}>
              {mode === 'register' && (
                <label>
                  Nama lengkap
                  <div className="input-wrap">
                    <Icon>
                      <circle cx="12" cy="8" r="4" />
                      <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
                    </Icon>
                    <input
                      autoComplete="name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Nama Anda"
                      required
                      minLength={2}
                    />
                  </div>
                </label>
              )}

              <label>
                Email perusahaan
                <div className="input-wrap">
                  <Icon>
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="m3 7 9 6 9-6" />
                  </Icon>
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="nama@perusahaan.co.id"
                    required
                  />
                </div>
              </label>

              <label>
                Kata sandi
                <div className="input-wrap">
                  <Icon>
                    <rect x="4" y="10" width="16" height="11" rx="2" />
                    <path d="M8 10V7a4 4 0 1 1 8 0v3" />
                  </Icon>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Masukkan kata sandi"
                    required
                    minLength={mode === 'register' ? 8 : undefined}
                  />
                  <button
                    className="visibility-button"
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    <Icon>
                      {showPassword ? (
                        <>
                          <path d="M3 3 21 21" />
                          <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                          <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 8.3 4.5 9 7-.3 1.1-1 2.3-2 3.4M6.2 6.2C4.4 7.5 3.3 9.4 3 12c.7 2.5 4 7 9 7 1.2 0 2.3-.3 3.3-.7" />
                        </>
                      ) : (
                        <>
                          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                          <circle cx="12" cy="12" r="3" />
                        </>
                      )}
                    </Icon>
                  </button>
                </div>
              </label>

              {mode === 'login' && (
                <div className="form-options">
                  <label className="remember-option">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(event) => setRemember(event.target.checked)}
                    />
                    Ingat sesi saya
                  </label>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setNotice('Silakan hubungi administrator untuk bantuan akses akun.')}
                  >
                    Lupa kata sandi?
                  </button>
                </div>
              )}

              {error && <p className="form-message error-message" role="alert">{error}</p>}
              {notice && <p className="form-message notice-message" role="status">{notice}</p>}

              <button className="primary-button" type="submit" disabled={loading}>
                {loading
                  ? 'Memproses…'
                  : mode === 'login'
                    ? (
                      <>
                        <Icon>
                          <path d="M10 17l5-5-5-5m5 5H3" />
                          <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
                        </Icon>
                        Masuk / Login
                      </>
                    )
                    : 'Daftar Akun / Register'}
              </button>
            </form>

            <div className="auth-switch">
              <span>{mode === 'login' ? 'Belum memiliki akun?' : 'Sudah memiliki akun?'}</span>
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login')
                  setError('')
                  setNotice('')
                }}
              >
                <Icon>
                  {mode === 'login' ? (
                    <>
                      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M19 8v6m3-3h-6" />
                    </>
                  ) : (
                    <>
                      <path d="M10 17l5-5-5-5m5 5H3" />
                      <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
                    </>
                  )}
                </Icon>
                {mode === 'login' ? 'Daftar Akun / Register' : 'Masuk ke akun'}
              </button>
            </div>
          </>
        </aside>
      </main>

      <footer className="site-footer">
        <span>© {new Date().getFullYear()} GoManagement. Seluruh hak cipta dilindungi.</span>
        <span>GoManagement Enterprise</span>
      </footer>
    </div>
  )
}

export default App