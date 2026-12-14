import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { apiRequest, checkApiHealth, type HealthResponse } from './api'
import './App.css'

type User = { id: number; name: string; email: string; role?: string }
type AuthResponse = { token: string; user: User; message: string }
type AuthMode = 'login' | 'register'
type Task = { code: string; title: string; priority: string; status: string; category: string; owner: string; checklist: string; comments: number; description?: string; dueDate?: string }
type ProjectStatus = 'active' | 'on_hold' | 'completed'
type Project = { id: number; name: string; key: string; description: string; status: ProjectStatus; color: string; ownerName: string }
type ProjectMember = { name: string; email: string; role: string }
type TimeEntry = { id: number; task: string; member: string; date: string; minutes: number }

function formatDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function getUserInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0] ?? '').join('').toUpperCase()
}

const initialTasks: Task[] = [
  { code: 'GM-101', title: 'Pemetaan skema data migrasi vendor', priority: 'Sedang', status: 'Backlog', category: 'Backend', owner: 'BS', checklist: '2/4', comments: 2, dueDate: '2026-12-16' },
  { code: 'GM-103', title: 'Panduan pengguna divisi HR', priority: 'Rendah', status: 'Backlog', category: 'Dokumentasi', owner: 'NK', checklist: '0/3', comments: 1, dueDate: '2026-12-20' },
  { code: 'GM-104', title: 'Integrasi SSO corporate LDAP', priority: 'Tinggi', status: 'Dikerjakan', category: 'Keamanan', owner: 'RP', checklist: '3/5', comments: 4, dueDate: '2026-12-15' },
  { code: 'GM-102', title: 'Optimasi query laporan keuangan', priority: 'Tinggi', status: 'Dikerjakan', category: 'Database', owner: 'SD', checklist: '2/3', comments: 3, dueDate: '2026-12-17' },
  { code: 'GM-105', title: 'Desain antarmuka portal karyawan', priority: 'Sedang', status: 'Review', category: 'UI/UX', owner: 'NK', checklist: '5/5', comments: 0, dueDate: '2026-12-18' },
  { code: 'GM-098', title: 'Konfigurasi firewall & VPN perusahaan', priority: 'Rendah', status: 'Selesai', category: 'Infrastruktur', owner: 'BS', checklist: '4/4', comments: 0, dueDate: '2026-12-10' },
]

const initialTimeEntries: TimeEntry[] = [
  { id: 1, task: 'GM-104 · Integrasi SSO LDAP', member: 'Raka Pratama', date: '2026-12-14', minutes: 150 },
  { id: 2, task: 'GM-102 · Optimasi Query Keuangan', member: 'Sinta Dewi', date: '2026-12-14', minutes: 195 },
  { id: 3, task: 'GM-098 · Konfigurasi Firewall', member: 'Budi Santoso', date: '2026-12-13', minutes: 105 },
  { id: 4, task: 'GM-105 · Desain Portal Karyawan', member: 'Nadia Kusuma', date: '2026-12-13', minutes: 240 },
]

const initialProjects: Project[] = [
  { id: 1, name: 'Implementasi ERP Q4', key: 'ERPQ4', description: 'Implementasi sistem ERP perusahaan dan migrasi proses bisnis.', status: 'active', color: 'project-blue', ownerName: 'Raka Pratama' },
  { id: 2, name: 'Migrasi Cloud Infrastruktur', key: 'CLOUD', description: 'Pemindahan infrastruktur dan layanan perusahaan ke cloud.', status: 'active', color: 'project-green', ownerName: 'Bima Saputra' },
  { id: 3, name: 'Portal Karyawan v2.4', key: 'PORTAL', description: 'Pengembangan portal layanan untuk seluruh karyawan.', status: 'on_hold', color: 'project-orange', ownerName: 'Nadia Kusuma' },
  { id: 4, name: 'Audit Keamanan ISO 27001', key: 'ISO27001', description: 'Persiapan audit keamanan dan pemenuhan kontrol ISO 27001.', status: 'completed', color: 'project-gray', ownerName: 'Sinta Dewi' },
]

const projectStatusOptions: { value: ProjectStatus; label: string }[] = [
  { value: 'active', label: 'Aktif' },
  { value: 'on_hold', label: 'Ditunda' },
  { value: 'completed', label: 'Selesai' },
]

function AdminDashboard({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [todayDate] = useState(() => new Date())
  const today = formatDateKey(todayDate)
  const [section, setSection] = useState('Manajemen Tugas')
  const [activeWorkspace, setActiveWorkspace] = useState(() => localStorage.getItem('gomanagement_active_workspace') || 'GoManagement Corp')
  const [projects, setProjects] = useState<Project[]>(() => {
    try {
      const saved = localStorage.getItem(`gomanagement_projects_${activeWorkspace}`)
      return saved ? JSON.parse(saved) as Project[] : activeWorkspace === 'GoManagement Corp' ? initialProjects : []
    } catch {
      return activeWorkspace === 'GoManagement Corp' ? initialProjects : []
    }
  })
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
  const [projectFormOpen, setProjectFormOpen] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [projectFormError, setProjectFormError] = useState('')
  const [projectSearch, setProjectSearch] = useState('')
  const [projectStatusFilter, setProjectStatusFilter] = useState('Semua Status')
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

  const [calendarDate, setCalendarDate] = useState(() => new Date(todayDate.getFullYear(), todayDate.getMonth(), 1))
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() => formatDateKey(todayDate))
  const [weekStartDate] = useState(() => {
    const date = new Date(todayDate)
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
    return formatDateKey(date)
  })
  const [selectedTimerTask, setSelectedTimerTask] = useState('GM-104')
  const [timerRunning, setTimerRunning] = useState(false)
  const [timerSeconds, setTimerSeconds] = useState(0)
  const [showManualTime, setShowManualTime] = useState(false)
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>(() => {
    try {
      const saved = localStorage.getItem(`gomanagement_time_entries_${activeWorkspace}`)
      return saved ? JSON.parse(saved) as TimeEntry[] : activeWorkspace === 'GoManagement Corp' ? initialTimeEntries : []
    } catch { return [] }
  })

  useEffect(() => {
    if (!timerRunning) return
    const interval = window.setInterval(() => setTimerSeconds(seconds => seconds + 1), 1000)
    return () => window.clearInterval(interval)
  }, [timerRunning])

  function saveTimeEntries(next: TimeEntry[]) {
    setTimeEntries(next)
    localStorage.setItem(`gomanagement_time_entries_${activeWorkspace}`, JSON.stringify(next))
  }

  function formatDuration(totalSeconds: number) {
    const hours = Math.floor(totalSeconds / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }

  function formatMinutes(totalMinutes: number) {
    return `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}j ${String(totalMinutes % 60).padStart(2, '0')}m`
  }

  function addManualTime(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const task = tasks.find(item => item.code === String(data.get('task')))
    const minutes = Number(data.get('hours')) * 60 + Number(data.get('minutes'))
    if (!task || minutes <= 0) return
    const next = [{
      id: Date.now(),
      task: `${task.code} · ${task.title}`,
      member: user.name || 'Admin',
      date: String(data.get('date')),
      minutes,
    }, ...timeEntries]
    saveTimeEntries(next)
    setShowManualTime(false)
  }

  function toggleTimer() {
    if (timerRunning) {
      if (timerSeconds > 0) {
        const task = tasks.find(item => item.code === selectedTimerTask)
        if (task) saveTimeEntries([{
          id: Date.now(), task: `${task.code} · ${task.title}`, member: user.name || 'Admin',
          date: formatDateKey(new Date()), minutes: Math.max(1, Math.round(timerSeconds / 60)),
        }, ...timeEntries])
      }
      setTimerRunning(false)
      setTimerSeconds(0)
    } else {
      setTimerRunning(true)
    }
  }

  const adminNav = [
    { label: 'Ringkasan', icon: '⌂' },
    { label: 'Manajemen Tugas', icon: '▤' },
    { label: 'Proyek', icon: '▰' },
    { label: 'Kalender & Jadwal', icon: '▦' },
    { label: 'Anggota Tim', icon: '♙' },
    { label: 'Laporan & Analitik', icon: '▥' },
    { label: 'Pengaturan', icon: '⚙' },
  ]

  const columns = ['Backlog', 'Dikerjakan', 'Review', 'Selesai']
  const completedTaskCount = tasks.filter(task => task.status === 'Selesai').length
  const inProgressTaskCount = tasks.filter(task => task.status === 'Dikerjakan').length
  const overdueTaskCount = tasks.filter(task => task.dueDate && task.dueDate < today && task.status !== 'Selesai').length
  const completionPercentage = tasks.length ? Math.round(completedTaskCount / tasks.length * 100) : 0
  const weeklyMinutes = timeEntries
    .filter(entry => entry.date >= weekStartDate && entry.date <= today)
    .reduce((sum, entry) => sum + entry.minutes, 0)
  const weeklyProgress = Math.min(100, Math.round(weeklyMinutes / (40 * 60) * 100))
  const monthKey = `${calendarDate.getFullYear()}-${String(calendarDate.getMonth() + 1).padStart(2, '0')}`
  const monthTimeEntries = timeEntries.filter(entry => entry.date.startsWith(monthKey))
  const tasksWithDeadlines = tasks
    .filter((task): task is Task & { dueDate: string } => Boolean(task.dueDate))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const summaryDeadlineTasks = tasksWithDeadlines
    .filter(task => task.status !== 'Selesai')
    .sort((a, b) => {
      const aIsOverdue = a.dueDate < today
      const bIsOverdue = b.dueDate < today
      if (aIsOverdue !== bIsOverdue) return aIsOverdue ? -1 : 1
      return a.dueDate.localeCompare(b.dueDate)
    })
    .slice(0, 5)
  const selectedDateTasks = tasksWithDeadlines.filter(task => task.dueDate === selectedCalendarDate)
  const taskOwnerOptions = Array.from(new Set([
    ...teamMembers.map(member => getUserInitials(member.name)),
    ...(editing?.owner ? [editing.owner] : []),
  ].filter(Boolean)))
  const filteredProjects = projects.filter(project =>
    `${project.name} ${project.key} ${project.description}`.toLowerCase().includes(projectSearch.trim().toLowerCase()) &&
    (projectStatusFilter === 'Semua Status' || project.status === projectStatusFilter)
  )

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

  function saveProjects(next: Project[]) {
    setProjects(next)
    localStorage.setItem(`gomanagement_projects_${activeWorkspace}`, JSON.stringify(next))
  }

  function openProjectForm(project: Project | null = null) {
    setEditingProject(project)
    setProjectFormError('')
    setProjectFormOpen(true)
  }

  function saveProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name')).trim()
    const key = String(data.get('key')).trim().toUpperCase()
    const description = String(data.get('description')).trim()
    const status = projectStatusOptions.find(option => option.value === data.get('status'))?.value

    if (!status) {
      setProjectFormError('Pilih status proyek yang valid.')
      return
    }

    if (projects.some(project => project.key.toLowerCase() === key.toLowerCase() && project.id !== editingProject?.id)) {
      setProjectFormError('Kode proyek sudah digunakan di workspace ini.')
      return
    }

    const project: Project = {
      id: editingProject?.id ?? Date.now(),
      name,
      key,
      description,
      status,
      color: editingProject?.color ?? ['project-blue', 'project-green', 'project-orange', 'project-gray'][projects.length % 4],
      ownerName: editingProject?.ownerName ?? user.name ?? 'Admin',
    }
    const next = editingProject
      ? projects.map(item => item.id === editingProject.id ? project : item)
      : [project, ...projects]

    saveProjects(next)
    setActiveProject(project.name)
    setSection('Proyek')
    setProjectFormOpen(false)
    setEditingProject(null)
    setProjectFormError('')
  }

  function removeProject(project: Project) {
    if (!window.confirm(`Hapus proyek "${project.name}"? Data tugas di workspace tidak ikut dihapus.`)) return

    const next = projects.filter(item => item.id !== project.id)
    saveProjects(next)
    if (activeProject === project.name) setActiveProject(next[0]?.name ?? '')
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
    if (!selectedTimerTask) setSelectedTimerTask(task.code)

    setShowForm(false)
    setEditing(null)
  }

  function openNewTask(status = 'Backlog', dueDate = '') {
    setEditing({
      code: '',
      title: '',
      priority: 'Sedang',
      status,
      category: '',
      owner: 'RP',
      checklist: '0/0',
      comments: 0,
      dueDate,
    })
    setShowForm(true)
  }

  function openTask(task: Task) {
    setSection('Manajemen Tugas')
    setEditing(task)
    setShowForm(true)
  }

  function moveTask(code: string, status: string) {
    saveTasks(tasks.map((task) => task.code === code ? { ...task, status } : task))
  }

  function removeTask(code: string) {
    if (window.confirm('Hapus tugas ini?')) {
      saveTasks(tasks.filter((task) => task.code !== code))
      if (selectedTimerTask === code) {
        setSelectedTimerTask(tasks.find(task => task.code !== code)?.code ?? '')
        setTimerRunning(false)
        setTimerSeconds(0)
      }
      setShowForm(false)
      setEditing(null)
    }
  }

  function changeCalendarMonth(offset: number) {
    const nextMonth = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + offset, 1)
    setCalendarDate(nextMonth)
    setSelectedCalendarDate(formatDateKey(nextMonth))
  }

  function chooseWorkspace(name: string) {
    const saved = localStorage.getItem(`gomanagement_tasks_${name}`) ||
      (name === 'GoManagement Corp' ? localStorage.getItem('gomanagement_tasks') : null)

    const nextTasks = saved ? JSON.parse(saved) as Task[] : name === 'GoManagement Corp' ? initialTasks : []
    const savedProjects = localStorage.getItem(`gomanagement_projects_${name}`)
    const nextProjects = savedProjects ? JSON.parse(savedProjects) as Project[] : name === 'GoManagement Corp' ? initialProjects : []
    const savedTimeEntries = localStorage.getItem(`gomanagement_time_entries_${name}`)
    setTasks(nextTasks)
    setProjects(nextProjects)
    setActiveProject(nextProjects[0]?.name ?? '')
    setTimeEntries(savedTimeEntries ? JSON.parse(savedTimeEntries) as TimeEntry[] : name === 'GoManagement Corp' ? initialTimeEntries : [])
    setSelectedTimerTask(nextTasks[0]?.code ?? '')
    setTimerRunning(false)
    setTimerSeconds(0)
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
  const isCalendarPage = section === 'Kalender & Jadwal'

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
            <div>
              <span>{projects.length}</span>
              <button type="button" aria-label="Buat proyek baru" onClick={() => openProjectForm()}>＋</button>
            </div>
          </div>

          <div className="sidebar-project-list">
            {projects.map((project) => (
              <button
                key={project.id}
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
                placeholder="Cari tugas (di Manajemen Tugas)..."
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
            <div className="executive-dashboard">
              <div className="executive-heading">
                <div>
                  <h1>Ringkasan Workspace</h1>
                  <p>Ikhtisar tugas dan waktu kerja di {activeWorkspace}. Angka diperbarui dari data workspace ini.</p>
                </div>
                <div className="executive-period">Hari ini: {todayDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
              </div>

              <section className="executive-stats" aria-label="Ringkasan tugas">
                <article className="executive-stat-card">
                  <div className="executive-stat-label">Total tugas</div>
                  <div className="executive-stat-value-row"><strong>{tasks.length}</strong><span className="executive-chip chip-blue">Workspace aktif</span></div>
                </article>
                <article className="executive-stat-card">
                  <div className="executive-stat-label">Sedang dikerjakan</div>
                  <div className="executive-stat-value-row"><strong className="value-blue">{inProgressTaskCount}</strong><span className="executive-chip chip-neutral">dari {tasks.length} tugas</span></div>
                </article>
                <article className="executive-stat-card">
                  <div className="executive-stat-label">Tugas selesai</div>
                  <div className="executive-stat-value-row"><strong className="value-green">{completedTaskCount}</strong><span className="executive-chip chip-green">{completionPercentage}% dari total</span></div>
                </article>
                <article className="executive-stat-card">
                  <div className="executive-stat-label">Tenggat terlewat</div>
                  <div className="executive-stat-value-row"><strong className={overdueTaskCount ? '' : 'value-green'}>{overdueTaskCount}</strong><span className="executive-chip chip-neutral">belum selesai</span></div>
                </article>
              </section>

              <div className="executive-content-grid">
                <section className="executive-panel executive-project-panel">
                  <header className="executive-panel-header">
                    <h2>Tenggat tugas</h2>
                    <button type="button" onClick={() => setSection('Kalender & Jadwal')}>Buka kalender</button>
                  </header>
                  <div className="executive-table-wrap">
                    <table className="executive-table">
                      <thead>
                        <tr>
                          <th>Tugas</th>
                          <th>Tenggat</th>
                          <th>Prioritas</th>
                          <th>Status</th>
                          <th>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summaryDeadlineTasks.map(task => (
                          <tr key={task.code}>
                            <td><b>{task.code} · {task.title}</b></td>
                            <td>{new Date(`${task.dueDate}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</td>
                            <td><span className={`priority priority-${task.priority.toLowerCase()}`}>{task.priority}</span></td>
                            <td>{task.dueDate < today ? `Terlambat · ${task.status}` : task.status}</td>
                            <td><button className="table-action" onClick={() => openTask(task)}>Ubah</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {summaryDeadlineTasks.length === 0 && <p className="empty-state">Belum ada tenggat untuk tugas aktif. Tambahkan tanggal tenggat saat membuat atau mengubah tugas.</p>}
                  </div>
                </section>

                <section className="executive-panel executive-activity-panel">
                  <header className="executive-panel-header">
                    <h2>Waktu kerja minggu ini</h2>
                  </header>
                  <div className="summary-time-panel">
                    <div className="summary-time-total">
                      <strong>{formatMinutes(weeklyMinutes)}</strong>
                      <span>dari target 40j 00m ({weeklyProgress}%)</span>
                    </div>
                    <div className="weekly-progress"><i style={{ width: `${weeklyProgress}%` }} /></div>
                    <h3>Catatan terbaru</h3>
                    {timeEntries.slice(0, 3).map(entry => (
                      <article className="summary-time-entry" key={entry.id}>
                        <div><b>{entry.task}</b><small>{entry.member} · {new Date(`${entry.date}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</small></div>
                        <strong>{formatMinutes(entry.minutes)}</strong>
                      </article>
                    ))}
                    {timeEntries.length === 0 && <p className="empty-state">Belum ada waktu kerja yang dicatat.</p>}
                    <button className="summary-calendar-link" type="button" onClick={() => setSection('Kalender & Jadwal')}>Buka kalender dan pencatatan waktu →</button>
                  </div>
                </section>
              </div>
            </div>
          ) : section === 'Proyek' ? (
            <div className="projects-page">
              <div className="page-heading">
                <div>
                  <p className="eyebrow">WORKSPACE · {activeWorkspace.toUpperCase()}</p>
                  <h1>Manajemen Proyek</h1>
                  <p className="page-subtitle">Buat dan kelola proyek. Kode proyek harus unik di dalam workspace ini.</p>
                </div>
                <button className="admin-primary" type="button" onClick={() => openProjectForm()}>
                  <span>＋</span> Buat Proyek
                </button>
              </div>

              <section className="project-stats-grid" aria-label="Ringkasan proyek">
                <article><span>Total proyek</span><strong>{projects.length}</strong></article>
                <article><span>Aktif</span><strong>{projects.filter(project => project.status === 'active').length}</strong></article>
                <article><span>Ditunda</span><strong>{projects.filter(project => project.status === 'on_hold').length}</strong></article>
                <article><span>Selesai</span><strong>{projects.filter(project => project.status === 'completed').length}</strong></article>
              </section>

              <div className="project-library-toolbar">
                <label>
                  <span aria-hidden="true">⌕</span>
                  <input value={projectSearch} onChange={event => setProjectSearch(event.target.value)} placeholder="Cari nama, kode, atau deskripsi proyek..." />
                </label>
                <select aria-label="Filter status proyek" value={projectStatusFilter} onChange={event => setProjectStatusFilter(event.target.value)}>
                  <option>Semua Status</option>
                  {projectStatusOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
                <small>{filteredProjects.length} dari {projects.length} proyek</small>
              </div>

              {filteredProjects.length > 0 ? (
                <div className="project-card-grid">
                  {filteredProjects.map(project => (
                    <article className={`project-card ${activeProject === project.name ? 'selected' : ''}`} key={project.id}>
                      <div className="project-card-top">
                        <div className="project-card-key"><i className={project.color} />{project.key}</div>
                        <span className={`project-status-badge status-${project.status}`}>
                          {projectStatusOptions.find(option => option.value === project.status)?.label}
                        </span>
                      </div>
                      <h2>{project.name}</h2>
                      <p>{project.description || 'Belum ada deskripsi proyek.'}</p>
                      <small className="project-owner">Penanggung jawab: {project.ownerName || 'Belum ditentukan'}</small>
                      <div className="project-card-actions">
                        <button type="button" className="table-action" onClick={() => {
                          setActiveProject(project.name)
                          openProjectForm(project)
                        }}>Ubah</button>
                        <button type="button" className="table-action danger" onClick={() => removeProject(project)}>Hapus</button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="project-empty-state">
                  <h2>{projects.length ? 'Tidak ada proyek yang cocok' : 'Belum ada proyek'}</h2>
                  <p>{projects.length ? 'Coba ubah kata pencarian atau filter status.' : 'Buat proyek pertama untuk mencatat nama, kode, deskripsi, dan statusnya.'}</p>
                  {projects.length === 0 && <button className="admin-primary" type="button" onClick={() => openProjectForm()}><span>＋</span> Buat Proyek</button>}
                </div>
              )}
            </div>
          ) : isCalendarPage ? (
            <div className="calendar-page">
              <section className="calendar-hero">
                <div>
                  <p className="eyebrow">WORKSPACE · JADWAL TUGAS</p>
                  <h1>Kalender &amp; Waktu Kerja</h1>
                  <p className="page-subtitle">Tenggat di kalender berasal dari tugas. Pilih tanggal untuk melihat tugasnya, atau catat durasi kerja dengan timer maupun secara manual.</p>
                </div>
                <div className="timer-panel">
                  <div className="timer-controls">
                    <select value={selectedTimerTask} onChange={event => setSelectedTimerTask(event.target.value)} aria-label="Pilih tugas untuk timer" disabled={tasks.length === 0}>
                      {tasks.map(task => <option key={task.code} value={task.code}>{task.code} · {task.title}</option>)}
                    </select>
                    <strong className={timerRunning ? 'timer-clock running' : 'timer-clock'}>{formatDuration(timerSeconds)}</strong>
                    <button className="timer-start" onClick={toggleTimer} type="button" disabled={tasks.length === 0}>{timerRunning ? 'Ⅱ Berhenti & Simpan' : '▶ Mulai Timer'}</button>
                  </div>
                  {tasks.length === 0 && <p className="timer-help">Buat tugas terlebih dahulu untuk mulai mencatat waktu.</p>}
                  <button className="manual-time-toggle" type="button" onClick={() => setShowManualTime(!showManualTime)} disabled={tasks.length === 0}>＋ Catat waktu manual</button>
                  {showManualTime && (
                    <form className="manual-time-form" onSubmit={addManualTime}>
                      <label>Tugas<select name="task" required defaultValue={selectedTimerTask}>{tasks.map(task => <option key={task.code} value={task.code}>{task.code} · {task.title}</option>)}</select></label>
                      <label>Tanggal<input name="date" type="date" required defaultValue={today} /></label>
                      <label>Jam<input name="hours" type="number" min="0" max="24" required defaultValue="1" /></label>
                      <label>Menit<input name="minutes" type="number" min="0" max="59" required defaultValue="0" /></label>
                      <button className="timer-start" type="submit">Simpan Catatan</button>
                    </form>
                  )}
                </div>
              </section>

              <div className="calendar-layout">
                <section className="calendar-card">
                  <header className="calendar-card-header">
                    <h2>{calendarDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</h2>
                    <div className="calendar-month-actions">
                      <button type="button" aria-label="Bulan sebelumnya" onClick={() => changeCalendarMonth(-1)}>‹</button>
                      <button type="button" aria-label="Bulan berikutnya" onClick={() => changeCalendarMonth(1)}>›</button>
                      <button type="button" onClick={() => {
                        setCalendarDate(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1))
                        setSelectedCalendarDate(today)
                      }}>Hari ini</button>
                    </div>
                    <div className="calendar-legend"><span><i className="legend-deadline" />Tenggat tugas</span></div>
                  </header>
                  <div className="calendar-grid">
                    {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(day => <div className="calendar-weekday" key={day}>{day}</div>)}
                    {Array.from({ length: 42 }, (_, index) => {
                      const firstDay = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1)
                      const offset = (firstDay.getDay() + 6) % 7
                      const dayDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), index - offset + 1)
                      const dateKey = formatDateKey(dayDate)
                      const isCurrentMonth = dayDate.getMonth() === calendarDate.getMonth()
                      const dayTasks = tasksWithDeadlines.filter(task => task.dueDate === dateKey)
                      return (
                        <button
                          type="button"
                          key={dateKey}
                          aria-label={`${dayDate.toLocaleDateString('id-ID')}${dayTasks.length ? `, ${dayTasks.length} tenggat tugas` : ', tidak ada tenggat tugas'}`}
                          onClick={() => {
                            setSelectedCalendarDate(dateKey)
                            if (!isCurrentMonth) setCalendarDate(new Date(dayDate.getFullYear(), dayDate.getMonth(), 1))
                          }}
                          className={`calendar-day ${isCurrentMonth ? '' : 'outside-month'} ${selectedCalendarDate === dateKey ? 'selected-day' : ''}`}
                        >
                          <span>{String(dayDate.getDate()).padStart(2, '0')}</span>
                          {dayTasks.slice(0, 2).map(task => <small className={`calendar-event ${task.status === 'Selesai' ? 'event-complete' : task.dueDate < today ? 'event-overdue' : 'event-deadline'}`} key={task.code} title={`${task.code} · ${task.title}`}>{task.code}</small>)}
                          {dayTasks.length > 2 && <small className="calendar-more-tasks">+{dayTasks.length - 2} tugas</small>}
                        </button>
                      )
                    })}
                  </div>
                  <div className="calendar-upcoming">
                    <span className="upcoming-icon">▦</span>
                    <div><b>Tenggat pada {new Date(`${selectedCalendarDate}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</b><small>{selectedDateTasks.length ? `${selectedDateTasks.length} tugas memiliki tenggat pada tanggal ini` : 'Tidak ada tugas dengan tenggat pada tanggal ini'}</small></div>
                  </div>
                  <div className="calendar-date-tasks">
                    {selectedDateTasks.map(task => (
                      <article className="calendar-date-task" key={task.code}>
                        <div>
                          <b>{task.code} · {task.title}</b>
                          <small>{task.status} · Prioritas {task.priority}{task.status !== 'Selesai' && task.dueDate < today ? ' · Terlewat' : ''}</small>
                        </div>
                        <button type="button" className="table-action" onClick={() => openTask(task)}>Buka tugas</button>
                      </article>
                    ))}
                    {selectedDateTasks.length === 0 && (
                      <button type="button" className="calendar-create-task" onClick={() => {
                        setSection('Manajemen Tugas')
                        openNewTask('Backlog', selectedCalendarDate)
                      }}>＋ Buat tugas dengan tenggat tanggal ini</button>
                    )}
                  </div>
                </section>

                <aside className="calendar-side-column">
                  <section className="weekly-total-card">
                    <div className="weekly-total-top"><span>Waktu kerja minggu ini</span><small>Target: 40j 00m</small></div>
                    <div className="weekly-total-value"><strong>{formatMinutes(weeklyMinutes)}</strong><b>{weeklyProgress}% dari target</b></div>
                    <div className="weekly-progress"><i style={{ width: `${weeklyProgress}%` }} /></div>
                  </section>
                  <section className="time-entry-card">
                    <header><h2>Catatan waktu kerja</h2><small>{calendarDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</small></header>
                    <div className="time-entry-labels"><b>Tugas &amp; Anggota</b><b>Durasi</b></div>
                    <div className="time-entry-list">
                      {monthTimeEntries.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8).map(entry => <article className="time-entry-row" key={entry.id}><div><b>{entry.task}</b><small>{entry.member} · {new Date(`${entry.date}T00:00:00`).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}</small></div><strong>{formatMinutes(entry.minutes)}</strong></article>)}
                      {monthTimeEntries.length === 0 && <p className="empty-state">Belum ada catatan waktu pada bulan ini.</p>}
                    </div>
                  </section>
                </aside>
              </div>
            </div>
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
                  <h1>Manajemen Tugas</h1>
                  <p className="page-subtitle">
                    Kelola tugas tim, prioritas, penanggung jawab, tenggat, dan progres pekerjaan.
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
                    <span className="stat-note neutral">Di workspace ini</span>
                  </div>
                  <span className="sparkline">⌁</span>
                </article>

                <article className="stat-card">
                  <span className="stat-icon amber">◷</span>
                  <div>
                    <small>Sedang Dikerjakan</small>
                    <strong>{inProgressTaskCount}</strong>
                    <span className="stat-note neutral">Dalam progres tim</span>
                  </div>
                </article>

                <article className="stat-card">
                  <span className="stat-icon green">✓</span>
                  <div>
                    <small>Tugas Selesai</small>
                    <strong>{completedTaskCount}</strong>
                    <span className="stat-note neutral">Progres selesai</span>
                  </div>
                </article>

                <article className="stat-card">
                  <span className="stat-icon violet">▣</span>
                  <div>
                    <small>Tenggat Terlewat</small>
                    <strong>{overdueTaskCount}</strong>
                    <span className="stat-note neutral">Tugas belum selesai</span>
                  </div>
                </article>
              </section>

              <section className="project-banner">
                <div className="project-mark">
                  {activeWorkspace.split(' ').slice(0, 2).map(word => word[0]).join('')}
                </div>

                <div className="project-info">
                  <div className="project-title-row">
                    <h2>{activeWorkspace}</h2>
                    <span className="status-pill">● Workspace aktif · {tasks.length} tugas</span>
                  </div>
                  <div className="project-meta">
                    <span>Progres penyelesaian tugas</span>
                    <span className="member-stack">
                      {teamMembers.slice(0, 3).map((member, index) => (
                        <i key={member.email || index}>{member.name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()}</i>
                      ))}
                      {teamMembers.length > 3 && <i>+{teamMembers.length - 3}</i>}
                    </span>
                    <span>{teamMembers.length} anggota</span>
                  </div>
                </div>

                <div className="project-progress">
                  <div>
                    <span>Tugas selesai</span>
                    <b>{completionPercentage}%</b>
                  </div>
                  <div className="progress-track"><i style={{ width: `${completionPercentage}%` }} /></div>
                </div>

                <button className="outline-button" onClick={() => setSection('Ringkasan')}>
                  Lihat Ringkasan →
                </button>
              </section>

              <div className="board-toolbar">
                <div>
                  <h2>Papan Tugas</h2>
                  <p>Daftar pekerjaan pada workspace {activeWorkspace}</p>
                </div>

                <div className="board-controls">
                  <select aria-label="Filter prioritas" value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)}>
                    <option>Semua Prioritas</option>
                    <option>Tinggi</option>
                    <option>Sedang</option>
                    <option>Rendah</option>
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
                            {task.dueDate && <small className="task-due-date">Tenggat: {new Date(`${task.dueDate}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</small>}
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
                        <th>WORKSPACE</th>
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
                          <td>{activeWorkspace}</td>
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
                <span>Menampilkan {visibleTasks.length} dari {tasks.length} tugas di workspace ini</span>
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

              <p className="eyebrow">WORKSPACE · {activeWorkspace.toUpperCase()}</p>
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
                    {taskOwnerOptions.map(owner => (
                      <option key={owner} value={owner}>{teamMembers.find(member => getUserInitials(member.name) === owner)?.name ?? owner}</option>
                    ))}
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
                <input type="date" name="dueDate" defaultValue={editing.dueDate || ''} />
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

        {projectFormOpen && (
          <div className="modal-backdrop" onMouseDown={event => {
            if (event.target === event.currentTarget) {
              setProjectFormOpen(false)
              setEditingProject(null)
              setProjectFormError('')
            }
          }}>
            <form className="task-modal project-modal" onSubmit={saveProject}>
              <button type="button" className="modal-close" aria-label="Tutup form proyek" onClick={() => {
                setProjectFormOpen(false)
                setEditingProject(null)
                setProjectFormError('')
              }}>×</button>
              <p className="eyebrow">WORKSPACE · {activeWorkspace.toUpperCase()}</p>
              <h2>{editingProject ? 'Ubah proyek' : 'Buat proyek baru'}</h2>
              <p className="workspace-modal-copy">Isi identitas proyek dan pilih statusnya. Kode proyek harus unik di workspace ini.</p>

              <label>Nama proyek
                <input autoFocus name="name" required minLength={2} maxLength={100} defaultValue={editingProject?.name ?? ''} placeholder="Contoh: Implementasi ERP" />
              </label>

              <label>Kode proyek
                <input name="key" required minLength={2} maxLength={12} pattern="[A-Za-z0-9_-]+" defaultValue={editingProject?.key ?? ''} placeholder="Contoh: ERPQ4" />
                <small className="project-key-help">2–12 karakter: huruf, angka, tanda hubung, atau garis bawah. Kode disimpan dalam huruf kapital.</small>
              </label>

              <label>Deskripsi
                <textarea name="description" rows={4} maxLength={500} defaultValue={editingProject?.description ?? ''} placeholder="Tujuan dan ruang lingkup proyek..." />
              </label>

              <label>Status proyek
                <select name="status" defaultValue={editingProject?.status ?? 'active'}>
                  {projectStatusOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>

              {projectFormError && <p className="form-message error-message" role="alert">{projectFormError}</p>}
              <div className="modal-actions">
                <button type="button" className="outline-button" onClick={() => {
                  setProjectFormOpen(false)
                  setEditingProject(null)
                  setProjectFormError('')
                }}>Batal</button>
                <button className="admin-primary" type="submit">{editingProject ? 'Simpan Perubahan' : 'Buat Proyek'}</button>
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

function UserDashboard({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [todayDate] = useState(() => new Date())
  const today = formatDateKey(todayDate)
  const [activeWorkspace] = useState(() => localStorage.getItem('gomanagement_active_workspace') || 'GoManagement Corp')
  const [tasks, setTasks] = useState<Task[]>(() => {
    try {
      const saved = localStorage.getItem(`gomanagement_tasks_${activeWorkspace}`) ||
        (activeWorkspace === 'GoManagement Corp' ? localStorage.getItem('gomanagement_tasks') : null)
      return saved ? JSON.parse(saved) as Task[] : activeWorkspace === 'GoManagement Corp' ? initialTasks : []
    } catch {
      return activeWorkspace === 'GoManagement Corp' ? initialTasks : []
    }
  })
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>(() => {
    try {
      const saved = localStorage.getItem(`gomanagement_time_entries_${activeWorkspace}`)
      return saved ? JSON.parse(saved) as TimeEntry[] : activeWorkspace === 'GoManagement Corp' ? initialTimeEntries : []
    } catch {
      return []
    }
  })
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('Semua Status')
  const [timerTaskCode, setTimerTaskCode] = useState('')
  const [timerRunning, setTimerRunning] = useState(false)
  const [timerSeconds, setTimerSeconds] = useState(0)
  const [showManualTime, setShowManualTime] = useState(false)
  const [notice, setNotice] = useState('')
  const [weekStartDate] = useState(() => {
    const date = new Date(todayDate)
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
    return formatDateKey(date)
  })

  const userCode = getUserInitials(user.name)
  const myTasks = tasks.filter(task => task.owner.toUpperCase() === userCode)
  const timerTask = myTasks.find(task => task.code === timerTaskCode) ?? myTasks.find(task => task.status !== 'Selesai')
  const visibleTasks = myTasks
    .filter(task =>
      `${task.code} ${task.title} ${task.category}`.toLowerCase().includes(query.trim().toLowerCase()) &&
      (statusFilter === 'Semua Status' || task.status === statusFilter)
    )
    .sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'))
  const upcomingTasks = myTasks
    .filter(task => task.dueDate && task.status !== 'Selesai')
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''))
    .slice(0, 5)
  const overdueCount = myTasks.filter(task => task.dueDate && task.dueDate < today && task.status !== 'Selesai').length
  const userTimeEntries = timeEntries.filter(entry => entry.member.toLowerCase() === user.name.toLowerCase())
  const weeklyMinutes = userTimeEntries
    .filter(entry => entry.date >= weekStartDate && entry.date <= today)
    .reduce((sum, entry) => sum + entry.minutes, 0)

  useEffect(() => {
    if (!timerRunning) return
    const interval = window.setInterval(() => setTimerSeconds(seconds => seconds + 1), 1000)
    return () => window.clearInterval(interval)
  }, [timerRunning])

  function persistTasks(next: Task[]) {
    setTasks(next)
    localStorage.setItem(`gomanagement_tasks_${activeWorkspace}`, JSON.stringify(next))
  }

  function updateTaskStatus(code: string, status: string) {
    persistTasks(tasks.map(task => task.code === code ? { ...task, status } : task))
    setNotice('Status tugas berhasil diperbarui.')
  }

  function persistTimeEntries(next: TimeEntry[]) {
    setTimeEntries(next)
    localStorage.setItem(`gomanagement_time_entries_${activeWorkspace}`, JSON.stringify(next))
  }

  function nextTimeEntryId() {
    return timeEntries.reduce((highestId, entry) => Math.max(highestId, entry.id), 0) + 1
  }

  function saveManualTime(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const task = myTasks.find(item => item.code === String(data.get('task')))
    const minutes = Number(data.get('hours')) * 60 + Number(data.get('minutes'))
    if (!task || minutes <= 0) return

    persistTimeEntries([{
      id: nextTimeEntryId(),
      task: `${task.code} · ${task.title}`,
      member: user.name,
      date: String(data.get('date')),
      minutes,
    }, ...timeEntries])
    setShowManualTime(false)
    setNotice('Catatan waktu berhasil disimpan.')
  }

  function toggleTimer() {
    if (timerRunning) {
      if (timerTask && timerSeconds > 0) {
        persistTimeEntries([{
          id: nextTimeEntryId(),
          task: `${timerTask.code} · ${timerTask.title}`,
          member: user.name,
          date: today,
          minutes: Math.max(1, Math.round(timerSeconds / 60)),
        }, ...timeEntries])
        setNotice('Waktu timer berhasil disimpan.')
      }
      setTimerRunning(false)
      setTimerSeconds(0)
      return
    }
    if (timerTask) {
      setTimerTaskCode(timerTask.code)
      setTimerRunning(true)
      setNotice('')
    }
  }

  function formatUserDuration(seconds: number) {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const remainder = seconds % 60
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
  }

  function formatUserMinutes(minutes: number) {
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}j ${String(minutes % 60).padStart(2, '0')}m`
  }

  return (
    <div className="user-shell">
      <header className="user-topbar">
        <a className="user-brand" href="#user-home">
          <img src="/gomanagement-symbol.png" alt="" />
          <span>GoManagement<small>AREA ANGGOTA</small></span>
        </a>
        <div className="user-account">
          <span className="user-avatar">{userCode || 'U'}</span>
          <span className="user-account-info"><b>{user.name}</b><small>{user.email || 'Anggota'}</small></span>
          <button type="button" onClick={onLogout}>Keluar</button>
        </div>
      </header>

      <main className="user-content" id="user-home">
        <section className="user-welcome">
          <div>
            <p className="eyebrow">WORKSPACE · {activeWorkspace.toUpperCase()}</p>
            <h1>Halo, {user.name}</h1>
            <p>Lihat tugas yang ditugaskan kepadamu, perbarui progres, dan catat waktu kerja.</p>
          </div>
          <span className="user-date">{todayDate.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </section>

        <section className="user-stats" aria-label="Ringkasan tugas saya">
          <article><span>Tugas saya</span><strong>{myTasks.length}</strong></article>
          <article><span>Perlu dikerjakan</span><strong>{myTasks.filter(task => task.status === 'Backlog').length}</strong></article>
          <article><span>Sedang dikerjakan</span><strong>{myTasks.filter(task => task.status === 'Dikerjakan').length}</strong></article>
          <article className={overdueCount ? 'user-stat-alert' : ''}><span>Tenggat terlewat</span><strong>{overdueCount}</strong></article>
        </section>

        {notice && <p className="user-notice" role="status">{notice}</p>}

        <div className="user-work-grid">
          <section className="user-panel user-task-panel">
            <header className="user-panel-header">
              <div><h2>Tugas Saya</h2><p>Hanya tugas dengan kode anggota {userCode || '—'} yang ditampilkan.</p></div>
              <span>{visibleTasks.length} tugas</span>
            </header>
            <div className="user-task-filters">
              <input aria-label="Cari tugas saya" value={query} onChange={event => setQuery(event.target.value)} placeholder="Cari nama, kode, atau kategori..." />
              <select aria-label="Filter status tugas" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
                <option>Semua Status</option>
                {['Backlog', 'Dikerjakan', 'Review', 'Selesai'].map(status => <option key={status}>{status}</option>)}
              </select>
            </div>
            <div className="user-task-list">
              {visibleTasks.map(task => (
                <article className="user-task-card" key={task.code}>
                  <div className="user-task-main">
                    <div className="user-task-badges">
                      <span className="task-code">{task.code}</span>
                      <span className={`priority priority-${task.priority.toLowerCase()}`}>{task.priority}</span>
                    </div>
                    <h3>{task.title}</h3>
                    {task.description && <p>{task.description}</p>}
                    <div className="user-task-meta">
                      <span>{task.category}</span>
                      {task.dueDate && <span className={task.dueDate < today && task.status !== 'Selesai' ? 'user-overdue' : ''}>Tenggat {new Date(`${task.dueDate}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                    </div>
                  </div>
                  <label className="user-status-control">Status
                    <select aria-label={`Perbarui status ${task.code}`} value={task.status} onChange={event => updateTaskStatus(task.code, event.target.value)}>
                      {['Backlog', 'Dikerjakan', 'Review', 'Selesai'].map(status => <option key={status}>{status}</option>)}
                    </select>
                  </label>
                </article>
              ))}
              {visibleTasks.length === 0 && (
                <div className="user-empty-state">
                  <h3>{myTasks.length ? 'Tidak ada tugas yang cocok' : 'Belum ada tugas untukmu'}</h3>
                  <p>{myTasks.length
                    ? 'Coba ubah kata pencarian atau filter status.'
                    : `Minta admin atau project manager menugaskan tugas dengan kode anggota ${userCode || 'akunmu'}.`}
                  </p>
                </div>
              )}
            </div>
          </section>

          <aside className="user-side-panels">
            <section className="user-panel user-deadline-panel">
              <header className="user-panel-header"><div><h2>Tenggat terdekat</h2><p>Tugas aktif dengan tanggal tenggat.</p></div></header>
              <div className="user-deadline-list">
                {upcomingTasks.map(task => (
                  <article key={task.code}>
                    <div><b>{task.title}</b><small>{task.code} · {task.status}</small></div>
                    <time className={task.dueDate && task.dueDate < today ? 'user-overdue' : ''}>{task.dueDate ? new Date(`${task.dueDate}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : '—'}</time>
                  </article>
                ))}
                {upcomingTasks.length === 0 && <p className="user-inline-empty">Tidak ada tenggat aktif.</p>}
              </div>
            </section>

            <section className="user-panel user-time-panel">
              <header className="user-panel-header"><div><h2>Catat waktu kerja</h2><p>Total minggu ini: <b>{formatUserMinutes(weeklyMinutes)}</b></p></div></header>
              <div className="user-timer-controls">
                <label>Pilih tugas
                  <select value={timerTaskCode || timerTask?.code || ''} onChange={event => setTimerTaskCode(event.target.value)} disabled={timerRunning || myTasks.length === 0}>
                    {myTasks.map(task => <option key={task.code} value={task.code}>{task.code} · {task.title}</option>)}
                  </select>
                </label>
                <strong className={timerRunning ? 'user-timer-clock running' : 'user-timer-clock'}>{formatUserDuration(timerSeconds)}</strong>
                <button type="button" className="admin-primary" onClick={toggleTimer} disabled={!timerTask}>
                  {timerRunning ? 'Berhenti & simpan' : 'Mulai timer'}
                </button>
                <button type="button" className="user-manual-toggle" onClick={() => setShowManualTime(!showManualTime)} disabled={myTasks.length === 0}>Catat manual</button>
              </div>
              {myTasks.length === 0 && <p className="user-inline-empty">Kamu perlu mendapat tugas sebelum mencatat waktu.</p>}
              {showManualTime && myTasks.length > 0 && (
                <form className="user-manual-form" onSubmit={saveManualTime}>
                  <label>Tugas<select name="task" required defaultValue={timerTask?.code}>{myTasks.map(task => <option key={task.code} value={task.code}>{task.code} · {task.title}</option>)}</select></label>
                  <label>Tanggal<input name="date" type="date" required defaultValue={today} /></label>
                  <div className="user-manual-duration">
                    <label>Jam<input name="hours" type="number" min="0" max="24" required defaultValue="1" /></label>
                    <label>Menit<input name="minutes" type="number" min="0" max="59" required defaultValue="0" /></label>
                  </div>
                  <button type="submit" className="admin-primary">Simpan catatan</button>
                </form>
              )}
              <div className="user-time-entries">
                <h3>Catatan terbaru</h3>
                {userTimeEntries.slice(0, 3).map(entry => (
                  <article key={entry.id}><span>{entry.task}<small>{new Date(`${entry.date}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</small></span><b>{formatUserMinutes(entry.minutes)}</b></article>
                ))}
                {userTimeEntries.length === 0 && <p className="user-inline-empty">Belum ada catatan waktu.</p>}
              </div>
            </section>
          </aside>
        </div>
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

    const authStorage = localStorage.getItem('auth_token') ? localStorage : sessionStorage
    const token = authStorage.getItem('auth_token')

    if (token) {
      let storedUser: User | null = null
      const serializedUser = authStorage.getItem('auth_user')
      if (serializedUser) {
        try {
          const parsed = JSON.parse(serializedUser) as Partial<User>
          if (typeof parsed.id === 'number' && typeof parsed.name === 'string' && typeof parsed.email === 'string' && typeof parsed.role === 'string') {
            storedUser = { id: parsed.id, name: parsed.name, email: parsed.email, role: parsed.role }
          }
        } catch {
          storedUser = null
        }
      }

      void apiRequest<{ claims: { user_id?: number } }>('/profile')
        .then(profile => setUser(storedUser ?? {
          id: profile.claims.user_id ?? 0,
          name: 'Pengguna GoManagement',
          email: '',
          role: 'member',
        }))
        .catch(() => {
          localStorage.removeItem('auth_token')
          sessionStorage.removeItem('auth_token')
          localStorage.removeItem('auth_user')
          sessionStorage.removeItem('auth_user')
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
      localStorage.removeItem('auth_user')
      sessionStorage.removeItem('auth_token')
      sessionStorage.removeItem('auth_user')
      const authStorage = remember ? localStorage : sessionStorage
      authStorage.setItem('auth_token', result.token)
      authStorage.setItem('auth_user', JSON.stringify(result.user))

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
    localStorage.removeItem('auth_user')
    sessionStorage.removeItem('auth_token')
    sessionStorage.removeItem('auth_user')
    setUser(null)
    setNotice('Anda sudah keluar dari akun.')
  }

  if (user) {
    return user.role?.toLowerCase() === 'member'
      ? <UserDashboard user={user} onLogout={logout} />
      : <AdminDashboard user={user} onLogout={logout} />
  }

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