import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  List,
  Plus,
  Trash2,
  MapPin,
  Clock,
} from 'lucide-react';
import { api } from '../api';
import type { Hearing } from '../types';

interface CalendarPageProps {
  hearings: Hearing[];
  onRefresh: () => Promise<void>;
  onOpenScheduleModal: (defaultDate?: string) => void;
  onOpenCase: (caseId: string) => void;
}

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const CalendarPage: React.FC<CalendarPageProps> = ({
  hearings,
  onRefresh,
  onOpenScheduleModal,
  onOpenCase,
}) => {
  const todayStr = formatYMD(new Date());
  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [listFilter, setListFilter] = useState<'today' | 'this_week' | 'upcoming' | 'all'>('upcoming');
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  const hearingsByDate = useMemo(() => {
    const map: Record<string, Hearing[]> = {};
    for (const h of hearings) {
      if (!map[h.hearing_date]) map[h.hearing_date] = [];
      map[h.hearing_date].push(h);
    }
    return map;
  }, [hearings]);

  const calendarCells = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const startOffset = firstDayOfMonth.getDay();
    const startDate = new Date(year, month, 1 - startOffset);

    const cells: Array<{ dateStr: string; dayNum: number; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      cells.push({
        dateStr: formatYMD(d),
        dayNum: d.getDate(),
        inMonth: d.getMonth() === month,
      });
    }
    return cells;
  }, [currentMonth]);

  const selectedDateHearings = hearingsByDate[selectedDate] || [];

  const filteredListHearings = useMemo(() => {
    const now = new Date(`${todayStr}T00:00:00`);
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    const startWeekStr = formatYMD(startOfWeek);
    const endWeekStr = formatYMD(endOfWeek);

    return hearings.filter((h) => {
      if (listFilter === 'today') return h.hearing_date === todayStr;
      if (listFilter === 'this_week') return h.hearing_date >= startWeekStr && h.hearing_date <= endWeekStr;
      if (listFilter === 'upcoming') return h.hearing_date >= todayStr;
      return true;
    });
  }, [hearings, listFilter, todayStr]);

  const monthLabel = currentMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' });

  const goPrevMonth = () => {
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const goNextMonth = () => {
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const goToday = () => {
    const now = new Date();
    setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDate(todayStr);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Calendar & Hearings</h1>
          <p className="page-subtitle">
            Manage court hearings, client meetings, and legal appointments
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'inline-flex',
              background: '#e7ecf5',
              padding: 4,
              borderRadius: 10,
              gap: 4,
            }}
          >
            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'calendar' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setViewMode('calendar')}
            >
              <CalendarIcon size={14} /> Calendar View
            </button>
            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setViewMode('list')}
            >
              <List size={14} /> List View
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onOpenScheduleModal(selectedDate)}
          >
            <Plus size={16} /> Add Hearing
          </button>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <div className="calendar-layout">
          <div className="card">
            <div className="card-body">
              <div className="calendar-toolbar">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={goPrevMonth}
                    aria-label="Previous month"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={goNextMonth}
                    aria-label="Next month"
                  >
                    <ChevronRight size={16} />
                  </button>
                  <h2 style={{ margin: '0 0 0 6px', fontSize: 18, fontWeight: 700 }}>{monthLabel}</h2>
                </div>

                <button type="button" className="btn btn-secondary btn-sm" onClick={goToday}>
                  Today
                </button>
              </div>

              <div className="calendar-grid">
                {DAYS_OF_WEEK.map((dow) => (
                  <div key={dow} className="calendar-dow">
                    {dow}
                  </div>
                ))}

                {calendarCells.map((cell) => {
                  const dayHearings = hearingsByDate[cell.dateStr] || [];
                  const isToday = cell.dateStr === todayStr;
                  const isSelected = cell.dateStr === selectedDate;

                  return (
                    <div
                      key={cell.dateStr}
                      className={`calendar-cell ${!cell.inMonth ? 'outside' : ''} ${
                        isSelected ? 'selected' : ''
                      } ${dayHearings.length > 0 ? 'has-hearing' : ''}`}
                      onClick={() => setSelectedDate(cell.dateStr)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className={`day-num ${isToday ? 'today' : ''}`}>{cell.dayNum}</span>
                        {dayHearings.length > 0 && (
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              color: 'var(--navy)',
                              background: '#e4ecfb',
                              padding: '1px 6px',
                              borderRadius: 999,
                            }}
                          >
                            {dayHearings.length}
                          </span>
                        )}
                      </div>

                      {dayHearings.slice(0, 2).map((h) => (
                        <div
                          key={h.id}
                          className={`hearing-chip ${
                            h.activity_type !== 'Hearing' ? 'meeting' : ''
                          }`}
                          title={`${h.hearing_time} - ${h.title}`}
                        >
                          {h.hearing_time ? `${h.hearing_time} ` : ''}
                          {h.title}
                        </div>
                      ))}

                      {dayHearings.length > 2 && (
                        <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--ink-muted)' }}>
                          +{dayHearings.length - 2} more
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', fontWeight: 600 }}>
                  Selected Date
                </div>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--navy)' }}>
                  {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-US', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenScheduleModal(selectedDate)}
              >
                <Plus size={14} /> Schedule
              </button>
            </div>

            <div className="card-body">
              <div
                style={{
                  background: '#f2f6fc',
                  borderRadius: 10,
                  padding: '10px 12px',
                  marginBottom: 14,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--navy)' }}>
                  Scheduled Hearings / Activities
                </span>
                <span className="status-badge status-pending">{selectedDateHearings.length}</span>
              </div>

              <div className="list-stack">
                {selectedDateHearings.map((h) => (
                  <div key={h.id} className="row-item">
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        <span className="tag-pill">{h.activity_type}</span>
                        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--navy)' }}>
                          <Clock size={12} style={{ verticalAlign: 'middle' }} />{' '}
                          {h.hearing_time || '10:30'}
                        </span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{h.title}</div>
                      {h.case_title && (
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--pending-fg)',
                            marginTop: 3,
                            cursor: 'pointer',
                            fontWeight: 600,
                          }}
                          onClick={() => h.case_id && onOpenCase(h.case_id)}
                        >
                          {h.case_title} ({h.case_number})
                        </div>
                      )}
                      {(h.court || h.courtroom) && (
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
                          <MapPin size={12} style={{ verticalAlign: 'middle' }} />{' '}
                          {[h.court, h.courtroom].filter(Boolean).join(' • ')}
                        </div>
                      )}
                      {h.purpose && (
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                          {h.purpose}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await api.deleteHearing(h.id);
                        await onRefresh();
                      }}
                      title="Delete hearing"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}

                {selectedDateHearings.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '20px 8px', color: 'var(--ink-muted)', fontSize: 13 }}>
                    No hearings scheduled for this date. Click <strong>Schedule</strong> above to add one.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="card-header" style={{ flexWrap: 'wrap' }}>
            <div className="filter-pills">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: 'this_week', label: 'This Week' },
                  { id: 'upcoming', label: 'Upcoming' },
                  { id: 'all', label: 'All' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`filter-pill ${listFilter === f.id ? 'active' : ''}`}
                  onClick={() => setListFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div style={{ fontSize: 13, color: 'var(--ink-muted)', fontWeight: 600 }}>
              {filteredListHearings.length} scheduled item(s)
            </div>
          </div>

          <div className="cases-table-wrap">
            <table className="cases-table">
              <thead>
                <tr>
                  <th>Date & Time</th>
                  <th>Type</th>
                  <th>Hearing / Activity</th>
                  <th>Case</th>
                  <th>Court & Room</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filteredListHearings.map((h) => (
                  <tr key={h.id} onClick={() => h.case_id && onOpenCase(h.case_id)}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{h.hearing_date}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{h.hearing_time}</div>
                    </td>
                    <td>
                      <span className="tag-pill">{h.activity_type}</span>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{h.title}</div>
                      {h.purpose && (
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{h.purpose}</div>
                      )}
                    </td>
                    <td>
                      {h.case_title ? (
                        <div>
                          <div style={{ fontWeight: 600 }}>{h.case_title}</div>
                          <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{h.case_number}</div>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--ink-muted)' }}>—</span>
                      )}
                    </td>
                    <td>{[h.court, h.courtroom].filter(Boolean).join(' • ') || '—'}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={async () => {
                          await api.deleteHearing(h.id);
                          await onRefresh();
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredListHearings.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: 'var(--ink-muted)', padding: 28 }}>
                      No hearings match the selected filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
