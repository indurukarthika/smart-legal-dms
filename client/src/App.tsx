import React, { useCallback, useEffect, useState } from 'react';
import {
  Scale,
  LayoutDashboard,
  Briefcase,
  Calendar as CalendarIcon,
  Users,
  Upload,
  LogOut,
  Bell,
  Building2,
  Laptop,
  Smartphone,
  Camera,
  UserCheck,
  FileText,
  Share2,
  Clock,
  CheckSquare,
  BarChart3,
} from 'lucide-react';
import { api, getToken, setToken } from './api';
import type {
  Advocate,
  CaseDocument,
  CaseShare,
  CaseStats,
  Client,
  DashboardOverview,
  DocumentCategory,
  Hearing,
  JuniorWorkItem,
  LegalCase,
} from './types';
import { AuthPage } from './components/AuthPage';
import { DashboardPage, type NavTab } from './components/DashboardPage';
import { CalendarPage } from './components/CalendarPage';
import { CasesPage } from './components/CasesPage';
import { CaseDetailsPage } from './components/CaseDetailsPage';
import { UploadDocumentDrawer } from './components/UploadDocumentDrawer';
import { JuniorWorkPage, SharedCasesJuniorPage } from './components/JuniorWorkPage';
import { DocumentsPage } from './components/DocumentsPage';
import {
  AddClientModal,
  ClientsPage,
  DocumentPreviewModal,
  EditCaseModal,
  EditProfileModal,
  ScheduleHearingModal,
} from './components/Modals';

const EMPTY_STATS: CaseStats = {
  total: 0,
  Active: 0,
  'Needs Review': 0,
  Pending: 0,
  Closed: 0,
};

function getInitials(name: string): string {
  return name
    .replace(/^Adv\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export const App: React.FC = () => {
  const [advocate, setAdvocate] = useState<Advocate | null>(null);
  const [booting, setBooting] = useState(true);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);

  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [cases, setCases] = useState<LegalCase[]>([]);
  const [caseStats, setCaseStats] = useState<CaseStats>(EMPTY_STATS);
  const [clients, setClients] = useState<Client[]>([]);
  const [hearings, setHearings] = useState<Hearing[]>([]);
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [documents, setDocuments] = useState<CaseDocument[]>([]);
  const [juniorWorkItems, setJuniorWorkItems] = useState<JuniorWorkItem[]>([]);
  const [mySharedCases, setMySharedCases] = useState<CaseShare[]>([]);
  const [caseRefreshKey, setCaseRefreshKey] = useState(0);

  // Modals / Drawers
  const [createCaseOpen, setCreateCaseOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadCaseId, setUploadCaseId] = useState<string>('');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleCaseId, setScheduleCaseId] = useState<string>('');
  const [scheduleDate, setScheduleDate] = useState<string | undefined>(undefined);
  const [addClientOpen, setAddClientOpen] = useState(false);
  const [editCaseTarget, setEditCaseTarget] = useState<LegalCase | null>(null);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<CaseDocument | null>(null);

  const loadWorkspace = useCallback(async (roleOverride?: 'Advocate' | 'Junior') => {
    const activeRole = roleOverride || advocate?.role || 'Advocate';
    const [ovRes, casesRes, clientsRes, hearingsRes, catsRes, docsRes] = await Promise.all([
      api.getDashboardOverview(),
      api.getCases(),
      api.getClients(),
      api.getHearings(),
      api.getCategories(),
      api.getDocuments(),
    ]);

    setOverview(ovRes);
    setCases(casesRes.cases);
    setCaseStats(casesRes.stats);
    setClients(clientsRes.clients);
    setHearings(hearingsRes.hearings);
    setCategories(catsRes.categories);
    setDocuments(docsRes.documents);

    if (activeRole === 'Advocate') {
      const jwRes = await api.getJuniorWork();
      setJuniorWorkItems(jwRes.items);
      setMySharedCases([]);
    } else {
      const sharedRes = await api.getMySharedCases();
      setMySharedCases(sharedRes.shares);
      setJuniorWorkItems([]);
    }

    setCaseRefreshKey((k) => k + 1);
  }, [advocate?.role]);

  useEffect(() => {
    const init = async () => {
      const token = getToken();
      if (!token) {
        setBooting(false);
        return;
      }
      try {
        const res = await api.me();
        setAdvocate(res.advocate);
        await loadWorkspace(res.advocate.role);
      } catch {
        setToken(null);
        setAdvocate(null);
      } finally {
        setBooting(false);
      }
    };
    init();
  }, []);

  const handleAuthenticated = async (adv: Advocate) => {
    setAdvocate(adv);
    setSelectedCaseId(null);
    setActiveTab('dashboard');
    await loadWorkspace(adv.role);
  };

  const handleLogout = () => {
    setToken(null);
    setAdvocate(null);
    setSelectedCaseId(null);
    setActiveTab('dashboard');
  };

  const openCaseDetails = (caseId: string) => {
    setSelectedCaseId(caseId);
  };

  const scrollToDashboardSection = (sectionId: string) => {
    setSelectedCaseId(null);
    setActiveTab('dashboard');
    setTimeout(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  if (booting) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--navy)' }}>
        Loading Vakilis Pro...
      </div>
    );
  }

  if (!advocate) {
    return <AuthPage onAuthenticated={handleAuthenticated} />;
  }

  const isAdvocate = advocate.role === 'Advocate';
  const unreadNotifs = overview?.notifications.filter((n) => !n.is_read).length || 0;

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon" style={{ width: 38, height: 38 }}>
            <Scale size={20} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 17 }}>Vakilis Pro</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.68)' }}>
              {isAdvocate ? 'Advocate Workspace' : 'Junior Workspace'}
            </div>
          </div>
        </div>

        <nav className="sidebar-nav" style={{ overflowY: 'auto' }}>
          <button
            type="button"
            className={`nav-item ${activeTab === 'dashboard' && !selectedCaseId ? 'active' : ''}`}
            onClick={() => {
              setSelectedCaseId(null);
              setActiveTab('dashboard');
            }}
          >
            <LayoutDashboard size={18} /> {isAdvocate ? 'Advocate Profile' : 'Junior Profile'}
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'cases' && !selectedCaseId ? 'active' : ''}`}
            onClick={() => {
              setSelectedCaseId(null);
              setActiveTab('cases');
            }}
          >
            <Briefcase size={18} /> My Cases
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'clients' && !selectedCaseId ? 'active' : ''}`}
            onClick={() => {
              setSelectedCaseId(null);
              setActiveTab('clients');
            }}
          >
            <Users size={18} /> My Clients
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'calendar' && !selectedCaseId ? 'active' : ''}`}
            onClick={() => {
              setSelectedCaseId(null);
              setActiveTab('calendar');
            }}
          >
            <CalendarIcon size={18} /> {isAdvocate ? 'Calendar' : 'Calendar & Hearings'}
          </button>

          {isAdvocate ? (
            <button
              type="button"
              className={`nav-item ${activeTab === 'junior-work' && !selectedCaseId ? 'active' : ''}`}
              onClick={() => {
                setSelectedCaseId(null);
                setActiveTab('junior-work');
              }}
            >
              <UserCheck size={18} /> Junior Work ({juniorWorkItems.length})
            </button>
          ) : (
            <button
              type="button"
              className={`nav-item ${activeTab === 'shared-cases' && !selectedCaseId ? 'active' : ''}`}
              onClick={() => {
                setSelectedCaseId(null);
                setActiveTab('shared-cases');
              }}
            >
              <Share2 size={18} /> Shared Cases ({mySharedCases.filter((s) => s.status === 'active').length})
            </button>
          )}

          <button
            type="button"
            className={`nav-item ${activeTab === 'documents' && !selectedCaseId ? 'active' : ''}`}
            onClick={() => {
              setSelectedCaseId(null);
              setActiveTab('documents');
            }}
          >
            <FileText size={18} /> My Documents
          </button>

          <button
            type="button"
            className="nav-item"
            onClick={() => scrollToDashboardSection('section-reminders')}
          >
            <Clock size={18} /> Reminders
          </button>

          {isAdvocate && (
            <button
              type="button"
              className="nav-item"
              onClick={() => scrollToDashboardSection('section-reports')}
            >
              <BarChart3 size={18} /> Monthly Reports
            </button>
          )}

          <button
            type="button"
            className="nav-item"
            onClick={() => scrollToDashboardSection('section-todos')}
          >
            <CheckSquare size={18} /> To-do List
          </button>

          <button
            type="button"
            className="nav-item"
            onClick={() => scrollToDashboardSection('section-notifications')}
          >
            <Bell size={18} /> Notifications {unreadNotifs > 0 ? `(${unreadNotifs})` : ''}
          </button>

          <button
            type="button"
            className="nav-item"
            onClick={() => {
              setUploadCaseId(selectedCaseId || cases[0]?.id || '');
              setUploadOpen(true);
            }}
          >
            <Upload size={18} /> Upload / Scan Doc
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="platform-pill">
            <Laptop size={14} /> <Smartphone size={14} />
            <span>Synced Desktop & Mobile</span>
          </div>
          <button type="button" className="nav-item" onClick={handleLogout}>
            <LogOut size={17} /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-area">
        <header className="topbar">
          <div
            className="advocate-profile-bar"
            style={{ cursor: 'pointer' }}
            onClick={() => setEditProfileOpen(true)}
            title="Click to edit profile"
          >
            <div className="avatar">
              {advocate.profile_picture ? (
                <img src={advocate.profile_picture} alt={advocate.name} />
              ) : (
                getInitials(advocate.name)
              )}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="advocate-name">{advocate.name}</span>
                <span
                  className="tag-pill"
                  style={{
                    background: isAdvocate ? '#e7f0ff' : '#f7f1e3',
                    color: isAdvocate ? '#0f2342' : '#8a5d10',
                  }}
                >
                  {advocate.role}
                </span>
              </div>
              <div className="office-name">
                <Building2 size={13} /> {advocate.office_name}
              </div>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => scrollToDashboardSection('section-notifications')}
              title="Notifications"
            >
              <Bell size={17} />
              {unreadNotifs > 0 && <span className="badge-dot">{unreadNotifs}</span>}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setEditProfileOpen(true)}
            >
              Profile
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleLogout}
              title="Sign out"
            >
              <LogOut size={15} />
            </button>
          </div>
        </header>

        <main className="page-content">
          {selectedCaseId ? (
            <CaseDetailsPage
              caseId={selectedCaseId}
              userRole={advocate.role}
              clients={clients}
              onBack={() => setSelectedCaseId(null)}
              onOpenUpload={(cid) => {
                setUploadCaseId(cid);
                setUploadOpen(true);
              }}
              onOpenAddHearing={(cid) => {
                setScheduleCaseId(cid);
                setScheduleDate(undefined);
                setScheduleOpen(true);
              }}
              onOpenEditCase={(c) => setEditCaseTarget(c)}
              onPreviewDocument={(doc) => setPreviewDoc(doc)}
              onCaseDataChanged={() => loadWorkspace(advocate.role)}
              refreshKey={caseRefreshKey}
            />
          ) : activeTab === 'dashboard' ? (
            <DashboardPage
              advocate={advocate}
              overview={overview}
              cases={cases}
              onRefresh={() => loadWorkspace(advocate.role)}
              onNavigate={(tab) => {
                setSelectedCaseId(null);
                setActiveTab(tab);
              }}
              onOpenCase={openCaseDetails}
              onQuickAddCase={() => {
                setSelectedCaseId(null);
                setActiveTab('cases');
                setCreateCaseOpen(true);
              }}
              onQuickAddClient={() => setAddClientOpen(true)}
              onQuickUploadDoc={() => {
                setUploadCaseId(cases[0]?.id || '');
                setUploadOpen(true);
              }}
              onQuickScheduleHearing={() => {
                setScheduleCaseId('');
                setScheduleDate(undefined);
                setScheduleOpen(true);
              }}
              onVerifyEmail={async () => {
                const res = await api.confirmEmailVerification();
                setAdvocate(res.advocate);
              }}
            />
          ) : activeTab === 'cases' ? (
            <CasesPage
              cases={cases}
              stats={caseStats}
              clients={clients}
              userRole={advocate.role}
              onRefresh={() => loadWorkspace(advocate.role)}
              onOpenCase={openCaseDetails}
              openCreateDrawer={createCaseOpen}
              setOpenCreateDrawer={setCreateCaseOpen}
            />
          ) : activeTab === 'calendar' ? (
            <CalendarPage
              hearings={hearings}
              onRefresh={() => loadWorkspace(advocate.role)}
              onOpenScheduleModal={(date) => {
                setScheduleCaseId('');
                setScheduleDate(date);
                setScheduleOpen(true);
              }}
              onOpenCase={openCaseDetails}
            />
          ) : activeTab === 'junior-work' && isAdvocate ? (
            <JuniorWorkPage items={juniorWorkItems} onOpenCase={openCaseDetails} />
          ) : activeTab === 'shared-cases' && !isAdvocate ? (
            <SharedCasesJuniorPage
              shares={mySharedCases}
              onRefresh={() => loadWorkspace(advocate.role)}
              onOpenCase={openCaseDetails}
            />
          ) : activeTab === 'documents' ? (
            <DocumentsPage
              documents={documents}
              categories={categories}
              onOpenUpload={() => {
                setUploadCaseId(cases[0]?.id || '');
                setUploadOpen(true);
              }}
              onPreviewDocument={(doc) => setPreviewDoc(doc)}
              onOpenCase={openCaseDetails}
            />
          ) : (
            <ClientsPage
              clients={clients}
              onOpenAddClient={() => setAddClientOpen(true)}
              onRefresh={() => loadWorkspace(advocate.role)}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav">
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'dashboard' && !selectedCaseId ? 'active' : ''}`}
          onClick={() => {
            setSelectedCaseId(null);
            setActiveTab('dashboard');
          }}
        >
          <LayoutDashboard size={18} />
          <span>Home</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'cases' ? 'active' : ''}`}
          onClick={() => {
            setSelectedCaseId(null);
            setActiveTab('cases');
          }}
        >
          <Briefcase size={18} />
          <span>Cases</span>
        </button>
        <button
          type="button"
          className="mobile-nav-btn"
          onClick={() => {
            setUploadCaseId(selectedCaseId || cases[0]?.id || '');
            setUploadOpen(true);
          }}
        >
          <Camera size={18} />
          <span>Scan/PDF</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'calendar' ? 'active' : ''}`}
          onClick={() => {
            setSelectedCaseId(null);
            setActiveTab('calendar');
          }}
        >
          <CalendarIcon size={18} />
          <span>Calendar</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${
            (isAdvocate ? activeTab === 'junior-work' : activeTab === 'shared-cases') ? 'active' : ''
          }`}
          onClick={() => {
            setSelectedCaseId(null);
            setActiveTab(isAdvocate ? 'junior-work' : 'shared-cases');
          }}
        >
          {isAdvocate ? <UserCheck size={18} /> : <Share2 size={18} />}
          <span>{isAdvocate ? 'Junior' : 'Shared'}</span>
        </button>
      </nav>

      {/* Global Side Panels & Modals */}
      <UploadDocumentDrawer
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        cases={cases}
        initialCaseId={uploadCaseId}
        categories={categories}
        onCategoryCreated={(newCat) => {
          setCategories((prev) =>
            prev.some((c) => c.id === newCat.id) ? prev : [...prev, newCat]
          );
        }}
        onUploaded={() => loadWorkspace(advocate.role)}
      />

      <ScheduleHearingModal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        cases={cases}
        defaultCaseId={scheduleCaseId}
        defaultDate={scheduleDate}
        onSaved={() => loadWorkspace(advocate.role)}
      />

      <AddClientModal
        open={addClientOpen}
        onClose={() => setAddClientOpen(false)}
        onSaved={() => loadWorkspace(advocate.role)}
      />

      <EditCaseModal
        caseRecord={editCaseTarget}
        clients={clients}
        onClose={() => setEditCaseTarget(null)}
        onSaved={() => loadWorkspace(advocate.role)}
      />

      <EditProfileModal
        open={editProfileOpen}
        advocate={advocate}
        onClose={() => setEditProfileOpen(false)}
        onUpdated={(updated) => setAdvocate(updated)}
      />

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
};
export default App;
