import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard, Database, FileCheck, Hotel, Package, Sparkles, Image, Video,
  Calendar, CheckCircle2, Send, Globe, BarChart3, Workflow, Palette, Plug,
  Users, ScrollText, Settings, LogOut, RefreshCw, Menu, X
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'portal', label: 'Portal Data', icon: Database },
  { id: 'visa', label: 'Visa Marketing', icon: FileCheck },
  { id: 'hotel', label: 'Hotel Marketing', icon: Hotel },
  { id: 'package', label: 'Package Marketing', icon: Package },
  { id: 'ai-studio', label: 'AI Content Studio', icon: Sparkles },
  { id: 'creative', label: 'Creative Studio', icon: Image },
  { id: 'reels', label: 'Reels Studio', icon: Video },
  { id: 'calendar', label: 'Marketing Calendar', icon: Calendar },
  { id: 'approval', label: 'Approval Center', icon: CheckCircle2 },
  { id: 'queue', label: 'Publishing Queue', icon: Send },
  { id: 'published', label: 'Published Posts', icon: Globe },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'automation', label: 'Automation (n8n)', icon: Workflow },
  { id: 'brand', label: 'Brand Settings', icon: Palette },
  { id: 'integrations', label: 'Integrations', icon: Plug },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'logs', label: 'System Logs', icon: ScrollText },
  { id: 'settings', label: 'Settings', icon: Settings }
];

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('tripzee_token') || '');
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Login state
  const [email, setEmail] = useState('admin@tripzee.com.bd');
  const [password, setPassword] = useState('TripzeeAdmin2026!');
  const [authError, setAuthError] = useState('');

  // Data state
  const [metrics, setMetrics] = useState(null);
  const [records, setRecords] = useState([]);
  const [contentItems, setContentItems] = useState([]);
  const [publishingLogs, setPublishingLogs] = useState([]);
  const [statusMsg, setStatusMsg] = useState('');

  // AI Studio state
  const [aiCategory, setAiCategory] = useState('VISA');
  const [aiLanguage, setAiLanguage] = useState('BN_EN');
  const [aiTone, setAiTone] = useState('Professional');
  const [aiSourceId, setAiSourceId] = useState('');

  const API_BASE = import.meta.env.VITE_API_URL || '';

  const apiFetch = async (url, options = {}) => {
    const res = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {})
      }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  };

  useEffect(() => {
    if (!token) return;
    apiFetch('/api/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => { setToken(''); localStorage.removeItem('tripzee_token'); });
  }, [token]);

  const loadDashboard = async () => {
    if (!token) return;
    try {
      const [m, r, c, p] = await Promise.all([
        apiFetch('/api/dashboard/metrics'),
        apiFetch('/api/portal/records'),
        apiFetch('/api/content'),
        apiFetch('/api/publishing/logs')
      ]);
      setMetrics(m);
      setRecords(r.records || []);
      setContentItems(c.items || []);
      setPublishingLogs(p.logs || []);
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [token, activeTab]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      localStorage.setItem('tripzee_token', data.token);
      setToken(data.token);
      setUser(data.user);
    } catch (err) {
      setAuthError(err.message);
    }
  };

  const handleSyncPortal = async () => {
    setStatusMsg('Syncing Tripzee Portal...');
    try {
      const res = await apiFetch('/api/portal/sync', { method: 'POST' });
      setStatusMsg(`Synced ${res.recordsFound} records (${res.source} mode, ${res.changesCount} changes).`);
      loadDashboard();
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handleGenerateAI = async (e) => {
    e.preventDefault();
    setStatusMsg('Generating bilingual content with Gemini...');
    try {
      await apiFetch('/api/ai/generate', {
        method: 'POST',
        body: JSON.stringify({ category: aiCategory, language: aiLanguage, tone: aiTone, sourceRecordId: aiSourceId || undefined })
      });
      setStatusMsg('Draft created! Review it in Approval Center.');
      setActiveTab('approval');
      loadDashboard();
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handleApprove = async (id) => {
    try {
      await apiFetch(`/api/approvals/${id}/approve`, { method: 'POST', body: JSON.stringify({}) });
      setStatusMsg('Content APPROVED and ready for publishing.');
      loadDashboard();
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handleReject = async (id) => {
    try {
      await apiFetch(`/api/approvals/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason: 'Needs revision' }) });
      setStatusMsg('Content REJECTED.');
      loadDashboard();
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handlePublish = async (id) => {
    try {
      const res = await apiFetch(`/api/publishing/publish/${id}`, { method: 'POST' });
      setStatusMsg(`Published (${res.status}): ${res.externalPostId}`);
      loadDashboard();
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const handleImageUpload = (id, file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        setStatusMsg('Uploading image...');
        await apiFetch(`/api/content/${id}/image`, {
          method: 'POST',
          body: JSON.stringify({ dataUrl: reader.result })
        });
        setStatusMsg('Image attached! Ready to publish with photo.');
        loadDashboard();
      } catch (err) {
        setStatusMsg(err.message);
      }
    };
    reader.readAsDataURL(file);
  };

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0E0B1F] p-4">
        <form onSubmit={handleLogin} className="w-full max-w-md bg-white rounded-2xl p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-[#0E0B1F] flex items-center justify-center text-[#D4FF3A] font-display font-bold">Z</div>
            <div>
              <h1 className="text-xl font-bold text-[#0E0B1F]">Tripzee Command Center</h1>
              <p className="text-xs text-[#5C5872]">AI Marketing Automation Platform</p>
            </div>
          </div>
          {authError && <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-700 text-sm">{authError}</div>}
          <label className="block text-sm font-medium mb-1">Email</label>
          <input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full border border-[#E4E1EE] rounded-lg px-3 py-2 mb-4" type="email" required />
          <label className="block text-sm font-medium mb-1">Password</label>
          <input value={password} onChange={(e) => setPassword(e.target.value)} className="w-full border border-[#E4E1EE] rounded-lg px-3 py-2 mb-6" type="password" required />
          <button type="submit" className="w-full bg-[#5B2EFF] hover:bg-[#4922d6] text-white font-semibold py-2.5 rounded-xl transition">
            Sign In
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F6F5FA]">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-30 w-64 bg-[#0E0B1F] text-white transform transition-transform lg:translate-x-0 lg:static ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} flex flex-col`}>
        <div className="p-5 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#D4FF3A] text-[#0E0B1F] font-display font-bold flex items-center justify-center">Z</span>
            <span className="font-display font-bold tracking-tight">TRIPZEE AI</span>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-white/70"><X size={20} /></button>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => { setActiveTab(id); setSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition ${
                activeTab === id ? 'bg-[#5B2EFF] text-white font-semibold' : 'text-white/70 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-white/10 flex items-center justify-between text-xs">
          <div>
            <div className="font-semibold">{user?.name || 'Admin'}</div>
            <div className="text-[#C9B8FF]">{user?.role}</div>
          </div>
          <button onClick={() => { setToken(''); localStorage.removeItem('tripzee_token'); }} className="p-2 hover:bg-white/10 rounded-lg" title="Logout">
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-[#E4E1EE] px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-lg border border-[#E4E1EE]"><Menu size={18} /></button>
            <h2 className="text-lg font-bold capitalize">{NAV_ITEMS.find((n) => n.id === activeTab)?.label}</h2>
          </div>
          <button onClick={handleSyncPortal} className="flex items-center gap-2 bg-[#0E0B1F] text-[#D4FF3A] px-4 py-2 rounded-xl text-sm font-semibold hover:opacity-90">
            <RefreshCw size={15} /> Sync Portal
          </button>
        </header>

        {statusMsg && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-[#C9B8FF]/30 border border-[#5B2EFF]/30 text-sm flex justify-between items-center">
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg('')} className="text-xs font-bold">Dismiss</button>
          </div>
        )}

        <main className="p-6 flex-1 overflow-y-auto">
          {activeTab === 'dashboard' && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Total Content', value: metrics?.total ?? 0 },
                { label: 'Drafts', value: metrics?.drafts ?? 0 },
                { label: 'Pending Approval', value: metrics?.pending ?? 0 },
                { label: 'Approved', value: metrics?.approved ?? 0 },
                { label: 'Scheduled', value: metrics?.scheduled ?? 0 },
                { label: 'Published', value: metrics?.published ?? 0 },
                { label: 'Failed', value: metrics?.failed ?? 0 },
                { label: 'Portal Records', value: metrics?.portalRecords ?? 0 }
              ].map((stat) => (
                <div key={stat.label} className="bg-white p-5 rounded-2xl border border-[#E4E1EE] shadow-sm">
                  <div className="text-xs text-[#5C5872] font-medium">{stat.label}</div>
                  <div className="text-2xl font-display font-bold mt-1">{stat.value}</div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'portal' && (
            <div className="bg-white rounded-2xl border border-[#E4E1EE] p-6">
              <h3 className="font-bold mb-4">Synced Tripzee Portal Records ({records.length})</h3>
              <div className="grid md:grid-cols-2 gap-4">
                {records.map((r) => (
                  <div key={r.id} className="p-4 rounded-xl border border-[#E4E1EE] bg-[#F6F5FA]">
                    <div className="flex justify-between items-start">
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#D4FF3A] text-[#0E0B1F]">{r.recordType}</span>
                      {r.price && <span className="font-bold text-[#5B2EFF]">৳{Number(r.price).toLocaleString()}</span>}
                    </div>
                    <div className="font-semibold mt-2">{r.title}</div>
                    <div className="text-xs text-[#5C5872] mt-1">{r.country} {r.destination ? `• ${r.destination}` : ''}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'ai-studio' && (
            <form onSubmit={handleGenerateAI} className="bg-white rounded-2xl border border-[#E4E1EE] p-6 max-w-2xl space-y-4">
              <h3 className="font-bold text-lg">Gemini AI Bilingual Content Studio</h3>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Category</label>
                  <select value={aiCategory} onChange={(e) => setAiCategory(e.target.value)} className="w-full border border-[#E4E1EE] rounded-lg p-2 text-sm">
                    <option value="VISA">Visa Marketing</option>
                    <option value="HOTEL">Hotel Promotion</option>
                    <option value="PACKAGE">Tour Package</option>
                    <option value="DESTINATION">Destination</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Language</label>
                  <select value={aiLanguage} onChange={(e) => setAiLanguage(e.target.value)} className="w-full border border-[#E4E1EE] rounded-lg p-2 text-sm">
                    <option value="BN_EN">Bengali + English</option>
                    <option value="BN">Bengali Only</option>
                    <option value="EN">English Only</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Tone</label>
                  <select value={aiTone} onChange={(e) => setAiTone(e.target.value)} className="w-full border border-[#E4E1EE] rounded-lg p-2 text-sm">
                    <option>Professional</option>
                    <option>Promotional</option>
                    <option>Informative</option>
                    <option>Friendly</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Verified Portal Source Record (Optional)</label>
                <select value={aiSourceId} onChange={(e) => setAiSourceId(e.target.value)} className="w-full border border-[#E4E1EE] rounded-lg p-2 text-sm">
                  <option value="">-- Select Portal Record --</option>
                  {records.map((r) => <option key={r.id} value={r.id}>[{r.recordType}] {r.title}</option>)}
                </select>
              </div>
              <button type="submit" className="bg-[#5B2EFF] text-white px-5 py-2.5 rounded-xl font-semibold text-sm hover:opacity-90">
                Generate Draft with Gemini
              </button>
            </form>
          )}

          {activeTab === 'approval' && (
            <div className="space-y-4">
              {contentItems.map((item) => (
                <div key={item.id} className="bg-white rounded-2xl border border-[#E4E1EE] p-5">
                  <div className="flex justify-between items-start gap-4">
                    <div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#F6F5FA] border border-[#E4E1EE]">{item.status}</span>
                      <h4 className="font-bold text-base mt-2">{item.title}</h4>
                      <p className="text-sm text-[#5C5872] mt-1 whitespace-pre-line">{item.caption}</p>
                      <div className="text-xs text-[#5B2EFF] mt-2">{item.hashtags?.join(' ')}</div>
                      {item.assets?.find((a) => a.assetType === 'IMAGE') && (
                        <img
                          src={item.assets.find((a) => a.assetType === 'IMAGE').filePath}
                          alt="Post visual"
                          className="mt-3 max-h-48 rounded-xl border border-[#E4E1EE] object-cover"
                        />
                      )}
                      {item.status !== 'PUBLISHED' && (
                        <label className="mt-3 inline-flex items-center gap-2 cursor-pointer bg-[#F6F5FA] hover:bg-[#E4E1EE] px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E4E1EE]">
                          <Image size={14} /> Upload Image
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(item.id, e.target.files?.[0])} />
                        </label>
                      )}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      {item.status !== 'APPROVED' && item.status !== 'PUBLISHED' && (
                        <button onClick={() => handleApprove(item.id)} className="bg-[#D4FF3A] text-[#0E0B1F] px-3 py-1.5 rounded-lg text-xs font-bold">Approve</button>
                      )}
                      {item.status !== 'REJECTED' && item.status !== 'PUBLISHED' && (
                        <button onClick={() => handleReject(item.id)} className="bg-red-50 text-red-700 px-3 py-1.5 rounded-lg text-xs font-bold">Reject</button>
                      )}
                      {item.status === 'APPROVED' && (
                        <button onClick={() => handlePublish(item.id)} className="bg-[#5B2EFF] text-white px-3 py-1.5 rounded-lg text-xs font-bold">Publish Now</button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {contentItems.length === 0 && <div className="text-sm text-[#5C5872]">No content items yet. Generate one in AI Content Studio!</div>}
            </div>
          )}

          {activeTab === 'published' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-[#E4E1EE] p-6">
                <h3 className="font-bold text-lg mb-4">Published Posts & Facebook Activity ({publishingLogs.length})</h3>
                {publishingLogs.length === 0 ? (
                  <p className="text-sm text-[#5C5872]">No posts published yet.</p>
                ) : (
                  <div className="space-y-3">
                    {publishingLogs.map((log) => (
                      <div key={log.id} className="p-4 rounded-xl border border-[#E4E1EE] bg-[#F6F5FA] flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-bold px-2 py-0.5 rounded ${log.status === 'SUCCESS' ? 'bg-green-100 text-green-800' : log.status === 'MOCK_SUCCESS' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'}`}>
                              {log.status}
                            </span>
                            <span className="text-xs text-[#5C5872]">{new Date(log.createdAt).toLocaleString()}</span>
                          </div>
                          <div className="font-bold mt-1">{log.contentItem?.title || 'Post'}</div>
                          <div className="text-xs text-[#5C5872] mt-1 line-clamp-2">{log.contentItem?.caption}</div>
                          {log.errorMessage && <div className="text-xs text-red-600 mt-1">{log.errorMessage}</div>}
                        </div>
                        {log.externalPostId && !log.externalPostId.startsWith('mock_') && (
                          <a
                            href={`https://www.facebook.com/${log.externalPostId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0 bg-[#5B2EFF] text-white px-3 py-2 rounded-lg text-xs font-bold text-center"
                          >
                            View on Facebook
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'queue' && (
            <div className="bg-white rounded-2xl border border-[#E4E1EE] p-6 space-y-3">
              <h3 className="font-bold text-lg mb-2">Publishing Queue (Approved & Scheduled)</h3>
              {contentItems.filter((i) => i.status === 'APPROVED' || i.status === 'SCHEDULED').map((item) => (
                <div key={item.id} className="p-4 rounded-xl border border-[#E4E1EE] flex justify-between items-center gap-4">
                  <div>
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#D4FF3A] text-[#0E0B1F]">{item.status}</span>
                    <div className="font-bold mt-1">{item.title}</div>
                  </div>
                  <button onClick={() => handlePublish(item.id)} className="bg-[#5B2EFF] text-white px-4 py-2 rounded-lg text-xs font-bold">
                    Publish Now
                  </button>
                </div>
              ))}
              {contentItems.filter((i) => i.status === 'APPROVED' || i.status === 'SCHEDULED').length === 0 && (
                <p className="text-sm text-[#5C5872]">No approved posts waiting in queue.</p>
              )}
            </div>
          )}

          {!['dashboard', 'portal', 'ai-studio', 'approval', 'published', 'queue'].includes(activeTab) && (
            <div className="bg-white rounded-2xl border border-[#E4E1EE] p-6">
              <h3 className="font-bold text-lg mb-2">{NAV_ITEMS.find((n) => n.id === activeTab)?.label}</h3>
              <p className="text-sm text-[#5C5872]">Module connected to Tripzee Marketing Command Center backend API.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
