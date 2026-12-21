import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Search, BookOpen, Compass, Layers, X, CheckCircle2 } from 'lucide-react';
import api from '../services/api';

const DDC_SECTIONS = [
  {
    code: '000',
    title: '000 — Generalities',
    shortLabel: '000 - COMPUTER SCIENCE, INFO & GENERAL WORKS',
    sinhala: 'පරිගණක විද්‍යාව සහ පොදු කෘති',
    description: 'Computer science, information systems, encyclopedias, and general reference works.',
    location: 'North-West Wing · Row 1, Bay 1',
    fill: '#d5f1f6',
    stroke: '#3ba3b8',
    shelf: '#6ec4d4',
    x: 20, y: 20, w: 138, h: 130,
  },
  {
    code: '100',
    title: '100 — Philosophy',
    shortLabel: '100 - PHILOSOPHY & PSYCHOLOGY',
    sinhala: 'දර්ශනය සහ මනෝවිද්‍යාව',
    description: 'Philosophy, ethics, logic, and psychology collections.',
    location: 'North Wing · Row 1, Bay 2',
    fill: '#e8daf5',
    stroke: '#8c5bb8',
    shelf: '#b18ad6',
    x: 170, y: 20, w: 138, h: 130,
  },
  {
    code: '200',
    title: '200 — Religion',
    shortLabel: '200 - RELIGION',
    sinhala: 'ආගම',
    description: 'World religions, Buddhist studies, theology, and comparative religion.',
    location: 'North Wing · Row 1, Bay 3',
    fill: '#fdf1c7',
    stroke: '#d4a62a',
    shelf: '#eccb6a',
    x: 320, y: 20, w: 138, h: 130,
  },
  {
    code: '300',
    title: '300 — Social Studies',
    shortLabel: '300 - SOCIAL SCIENCES',
    sinhala: 'සමාජ විද්‍යාව',
    description: 'Sociology, economics, law, politics, and education.',
    location: 'North Wing · Row 1, Bay 4',
    fill: '#fcd9d6',
    stroke: '#de5b50',
    shelf: '#ee928a',
    x: 470, y: 20, w: 138, h: 130,
  },
  {
    code: '400',
    title: '400 — Language',
    shortLabel: '400 - LANGUAGE',
    sinhala: 'භාෂාව',
    description: 'Sinhala, Tamil, English, and world linguistics & dictionaries.',
    location: 'North-East Wing · Row 1, Bay 5',
    fill: '#fde5cc',
    stroke: '#e6862e',
    shelf: '#f4b072',
    x: 620, y: 20, w: 138, h: 130,
  },
  {
    code: '500',
    title: '500 — Natural Science & Math',
    shortLabel: '500 - SCIENCE & MATHEMATICS',
    sinhala: 'විද්‍යාව සහ ගණිතය',
    description: 'Mathematics, physics, chemistry, astronomy, earth science, and biology.',
    location: 'West Wing · Row 2, Bay 1',
    fill: '#d3f0dd',
    stroke: '#409662',
    shelf: '#7bc698',
    x: 20, y: 170, w: 138, h: 130,
  },
  {
    code: '600',
    title: '600 — Technology',
    shortLabel: '600 - TECHNOLOGY & APPLIED SCIENCES',
    sinhala: 'තාක්ෂණය සහ ව්‍යවහාරික විද්‍යාව',
    description: 'Engineering, medicine, agriculture, home economics, and management.',
    location: 'Central Wing · Row 2, Bay 2',
    fill: '#e8f2cf',
    stroke: '#83a13d',
    shelf: '#b3cc78',
    x: 170, y: 170, w: 138, h: 130,
  },
  {
    code: '700',
    title: '700 — Arts',
    shortLabel: '700 - ARTS & RECREATION',
    sinhala: 'කලා සහ විනෝදාස්වාදය',
    description: 'Fine arts, architecture, music, photography, cinema, and sports.',
    location: 'Central Wing · Row 2, Bay 3',
    fill: '#fadbe9',
    stroke: '#d66198',
    shelf: '#eb9ec2',
    x: 320, y: 170, w: 138, h: 130,
  },
  {
    code: '800',
    title: '800 — Literature',
    shortLabel: '800 - LITERATURE',
    sinhala: 'සාහිත්‍යය',
    description: 'Novels, poetry, drama, Sinhala & English classics, and literary criticism.',
    location: 'Central Wing · Row 2, Bay 4',
    fill: '#dce1f5',
    stroke: '#5b6bb3',
    shelf: '#95a1d6',
    x: 470, y: 170, w: 138, h: 130,
  },
  {
    code: '900',
    title: '900 — Geology & History',
    shortLabel: '900 - HISTORY, GEOGRAPHY & BIOGRAPHY',
    sinhala: 'ඉතිහාසය, භූගෝල විද්‍යාව සහ චරිතාපදාන',
    description: 'World & Sri Lankan history, geography, travel, and biographies.',
    location: 'East Wing · Row 2, Bay 5',
    fill: '#efe3d3',
    stroke: '#a87d4c',
    shelf: '#cfb08c',
    x: 620, y: 170, w: 138, h: 130,
  },
];

const FACILITY_ZONES = [
  {
    id: 'restrooms',
    title: 'Restrooms',
    sinhala: 'වැසිකිළි',
    description: 'Public washroom facilities located near the north-east corridor.',
    location: 'North-East Annex',
    fill: '#f1f5f9',
    stroke: '#64748b',
    x: 770, y: 20, w: 92, h: 130,
  },
  {
    id: 'staff-office',
    title: 'Staff Room / Office',
    sinhala: 'කාර්ය මණ්ඩල කාමරය',
    description: 'Library administration, cataloging office, and staff workspace (authorized personnel).',
    location: 'Far East Wing',
    fill: '#e2e8f0',
    stroke: '#475569',
    x: 870, y: 20, w: 110, h: 130,
  },
  {
    id: 'e-library',
    title: 'E-Library / Computer Lab',
    sinhala: 'විද්‍යුත් පුස්තකාලය',
    description: '10 public workstations with internet access, e-books, and digital research terminals.',
    location: 'South-West Wing',
    fill: '#f0f9ff',
    stroke: '#0284c7',
    x: 20, y: 318, w: 155, h: 112,
  },
  {
    id: 'study-area',
    title: 'Study Area / Reading Tables',
    sinhala: 'පොත් කියවීමේ ශාලාව',
    description: 'Quiet reading tables with power outlets for individual and group study.',
    location: 'Central Hall',
    fill: '#fefce8',
    stroke: '#ca8a04',
    x: 185, y: 318, w: 265, h: 112,
  },
  {
    id: 'reference',
    title: 'Reference Section & Sri Lanka Collection',
    sinhala: 'විමර්ශන අංශය සහ දේශීය එකතුව',
    description: 'In-library reference encyclopedias, archival records, and Sri Lankan heritage books.',
    location: 'South-East Wing',
    fill: '#fff7ed',
    stroke: '#c2410c',
    x: 460, y: 318, w: 298, h: 112,
  },
  {
    id: 'children',
    title: "Children's Section",
    sinhala: 'ළමා අංශය',
    description: 'Storybooks, illustrated books, activity tables, and young reader seating.',
    location: 'Front-West Corner',
    fill: '#fdf2f8',
    stroke: '#db2777',
    x: 20, y: 444, w: 280, h: 112,
  },
  {
    id: 'entrance',
    title: 'Main Entrance / Lobby',
    sinhala: 'ප්‍රධාන පිවිසුම',
    description: 'Main library entrance, bag drop, directory board, and "You Are Here" orientation point.',
    location: 'Front Center',
    fill: '#eef2ff',
    stroke: '#4f46e5',
    x: 310, y: 444, w: 140, h: 112,
  },
  {
    id: 'circulation',
    title: 'Circulation & Help Desk',
    sinhala: 'පොත් නිකුත් කිරීම සහ භාරගැනීම',
    description: 'Book borrowing, returns, reservations pickup, membership inquiries, and fine payments.',
    location: 'Front Center-East',
    fill: '#ecfdf5',
    stroke: '#059669',
    x: 460, y: 444, w: 135, h: 112,
  },
  {
    id: 'periodicals',
    title: 'Periodicals & Newspapers',
    sinhala: 'පුවත්පත් සහ සඟරා කියවීමේ අංශය',
    description: 'Daily national newspapers, weekly magazines, and academic journals.',
    location: 'Front-East Corner',
    fill: '#f5f3ff',
    stroke: '#7c3aed',
    x: 605, y: 444, w: 153, h: 112,
  },
];

const LibraryInteriorMap = ({
  books: externalBooks = null,
  selectedCategoryCode = null,
  onSelectCategory = null,
  title = 'Thalahena Public Library — Interior Map',
  subtitle = 'Interactive Dewey Decimal Classification (DDC) floor plan & library facilities',
}) => {
  const [books, setBooks] = useState(externalBooks || []);
  const [activeId, setActiveId] = useState(selectedCategoryCode || '800');
  const [hoveredId, setHoveredId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (externalBooks && externalBooks.length > 0) {
      setBooks(externalBooks);
      return;
    }
    let mounted = true;
    const loadBooks = async () => {
      try {
        const res = await api.get('/books');
        if (mounted && Array.isArray(res.data)) {
          setBooks(res.data);
        }
      } catch (err) {
        console.error('Error loading books for map:', err);
      }
    };
    loadBooks();
    return () => {
      mounted = false;
    };
  }, [externalBooks]);

  useEffect(() => {
    if (selectedCategoryCode) {
      setActiveId(selectedCategoryCode);
    }
  }, [selectedCategoryCode]);

  const booksByCode = useMemo(() => {
    const map = {};
    DDC_SECTIONS.forEach((s) => {
      map[s.code] = [];
    });
    books.forEach((book) => {
      const cat = (book.category || '').trim();
      const match = cat.match(/^(\d{3})/);
      if (match && map[match[1]]) {
        map[match[1]].push(book);
      }
    });
    return map;
  }, [books]);

  const matchedIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return new Set();
    const hits = new Set();

    DDC_SECTIONS.forEach((sec) => {
      const secBooks = booksByCode[sec.code] || [];
      const inMeta =
        sec.code.includes(q) ||
        sec.title.toLowerCase().includes(q) ||
        sec.shortLabel.toLowerCase().includes(q) ||
        sec.description.toLowerCase().includes(q);
      const inBooks = secBooks.some(
        (b) =>
          (b.title || '').toLowerCase().includes(q) ||
          (b.author?.name || '').toLowerCase().includes(q) ||
          (b.category || '').toLowerCase().includes(q)
      );
      if (inMeta || inBooks) hits.add(sec.code);
    });

    FACILITY_ZONES.forEach((z) => {
      if (
        z.title.toLowerCase().includes(q) ||
        z.description.toLowerCase().includes(q) ||
        z.location.toLowerCase().includes(q)
      ) {
        hits.add(z.id);
      }
    });

    return hits;
  }, [searchQuery, booksByCode]);

  const activeDdc = DDC_SECTIONS.find((s) => s.code === activeId);
  const activeFacility = FACILITY_ZONES.find((z) => z.id === activeId);
  const activeZone = activeDdc || activeFacility || DDC_SECTIONS[0];
  const activeBooks = activeDdc ? booksByCode[activeDdc.code] || [] : [];

  const handleZoneClick = (id, isDdc) => {
    setActiveId(id);
    if (onSelectCategory) {
      onSelectCategory(isDdc ? id : null);
    }
  };

  return (
    <div className="premium-card" style={{ marginBottom: '2rem', padding: '1.5rem' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Compass size={22} color="var(--primary)" />
            {title}
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.2rem' }}>{subtitle}</p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', minWidth: '260px' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: '0.85rem',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
              }}
              placeholder="Locate book, category (e.g. 800), or facility..."
              style={{ padding: '0.55rem 2.2rem 0.55rem 2.4rem', fontSize: '0.875rem' }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '0.6rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  display: 'flex',
                }}
                aria-label="Clear map search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {onSelectCategory && selectedCategoryCode && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="btn-secondary"
              style={{ padding: '0.5rem 0.9rem', fontSize: '0.825rem' }}
            >
              Show All Categories
            </button>
          )}
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 2.2fr) minmax(270px, 1fr)',
          gap: '1.25rem',
          alignItems: 'start',
        }}
      >
        <div
          style={{
            background: '#fafaf9',
            border: '1px solid var(--border-light)',
            borderRadius: '0.75rem',
            padding: '0.85rem',
            overflowX: 'auto',
          }}
        >
          <svg
            viewBox="0 0 1000 580"
            style={{ width: '100%', height: 'auto', minWidth: '640px', display: 'block', userSelect: 'none' }}
            role="img"
            aria-label="Thalahena Public Library Interactive Interior Floor Plan"
          >
            <defs>
              <pattern id="floor-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e2e8f0" strokeWidth="0.6" />
              </pattern>
            </defs>

            <rect x="0" y="0" width="1000" height="580" fill="url(#floor-grid)" rx="10" />
            <rect x="14" y="14" width="972" height="548" fill="none" stroke="#475569" strokeWidth="4" rx="4" />
            <rect x="768" y="162" width="214" height="394" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" rx="6" />

            {DDC_SECTIONS.map((sec) => {
              const count = (booksByCode[sec.code] || []).length;
              const isSelected = activeId === sec.code;
              const isHovered = hoveredId === sec.code;
              const isMatched = matchedIds.has(sec.code);
              const dimmed = searchQuery.trim() && !isMatched;

              return (
                <g
                  key={sec.code}
                  onClick={() => handleZoneClick(sec.code, true)}
                  onMouseEnter={() => setHoveredId(sec.code)}
                  onMouseLeave={() => setHoveredId(null)}
                  style={{ cursor: 'pointer', opacity: dimmed ? 0.35 : 1, transition: 'opacity 0.2s ease' }}
                >
                  <rect
                    x={sec.x}
                    y={sec.y}
                    width={sec.w}
                    height={sec.h}
                    rx="6"
                    fill={sec.fill}
                    stroke={isSelected || isMatched ? '#1e1b4b' : sec.stroke}
                    strokeWidth={isSelected || isMatched ? 3 : isHovered ? 2.2 : 1.4}
                  />

                  {[0, 1, 2, 3].map((i) => (
                    <rect
                      key={i}
                      x={sec.x + 14 + i * 31}
                      y={sec.y + 12}
                      width="16"
                      height="32"
                      rx="2"
                      fill={sec.shelf}
                      opacity="0.7"
                    />
                  ))}
                  {[0, 1, 2, 3].map((i) => (
                    <rect
                      key={`b-${i}`}
                      x={sec.x + 14 + i * 31}
                      y={sec.y + 94}
                      width="16"
                      height="26"
                      rx="2"
                      fill={sec.shelf}
                      opacity="0.7"
                    />
                  ))}

                  <rect
                    x={sec.x + 8}
                    y={sec.y + 49}
                    width={sec.w - 16}
                    height="39"
                    rx="4"
                    fill="rgba(255,255,255,0.92)"
                    stroke={sec.stroke}
                    strokeWidth="0.9"
                  />
                  <text
                    x={sec.x + sec.w / 2}
                    y={sec.y + 64}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight="700"
                    fill="#0f172a"
                  >
                    {sec.code}
                  </text>
                  <text
                    x={sec.x + sec.w / 2}
                    y={sec.y + 79}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="600"
                    fill="#334155"
                  >
                    {sec.title.replace(`${sec.code} — `, '')}
                  </text>

                  <rect
                    x={sec.x + sec.w - 40}
                    y={sec.y + 5}
                    width="34"
                    height="17"
                    rx="8"
                    fill={sec.stroke}
                  />
                  <text
                    x={sec.x + sec.w - 23}
                    y={sec.y + 17}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="700"
                    fill="#ffffff"
                  >
                    {count}
                  </text>
                </g>
              );
            })}

            {[158, 308, 458, 608, 758].map((px) => (
              <rect key={px} x={px} y="154" width="10" height="10" fill="#64748b" rx="1.5" />
            ))}

            {FACILITY_ZONES.map((z) => {
              const isSelected = activeId === z.id;
              const isHovered = hoveredId === z.id;
              const isMatched = matchedIds.has(z.id);
              const dimmed = searchQuery.trim() && !isMatched;

              return (
                <g
                  key={z.id}
                  onClick={() => handleZoneClick(z.id, false)}
                  onMouseEnter={() => setHoveredId(z.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  style={{ cursor: 'pointer', opacity: dimmed ? 0.35 : 1, transition: 'opacity 0.2s ease' }}
                >
                  <rect
                    x={z.x}
                    y={z.y}
                    width={z.w}
                    height={z.h}
                    rx="6"
                    fill={z.fill}
                    stroke={isSelected || isMatched ? '#1e1b4b' : z.stroke}
                    strokeWidth={isSelected || isMatched ? 3 : isHovered ? 2.2 : 1.4}
                  />

                  {z.id === 'study-area' &&
                    [0, 1, 2].map((col) =>
                      [0, 1].map((row) => (
                        <rect
                          key={`t-${col}-${row}`}
                          x={z.x + 28 + col * 82}
                          y={z.y + 14 + row * 68}
                          width="46"
                          height="20"
                          rx="3"
                          fill="#eab308"
                          opacity="0.35"
                        />
                      ))
                    )}

                  {z.id === 'e-library' &&
                    [0, 1, 2, 3].map((i) => (
                      <rect
                        key={`pc-${i}`}
                        x={z.x + 14 + i * 34}
                        y={z.y + 12}
                        width="22"
                        height="14"
                        rx="2"
                        fill="#0284c7"
                        opacity="0.35"
                      />
                    ))}

                  {z.id === 'entrance' && (
                    <g>
                      <circle cx={z.x + z.w / 2} cy={z.y + 26} r="9" fill="#ef4444" />
                      <circle cx={z.x + z.w / 2} cy={z.y + 26} r="3.5" fill="#ffffff" />
                      <text
                        x={z.x + z.w / 2}
                        y={z.y + 46}
                        textAnchor="middle"
                        fontSize="8.5"
                        fontWeight="800"
                        fill="#dc2626"
                      >
                        YOU ARE HERE
                      </text>
                      <path
                        d={`M ${z.x + 48} ${z.y + z.h} A 22 22 0 0 1 ${z.x + 70} ${z.y + z.h - 22}`}
                        fill="none"
                        stroke="#4f46e5"
                        strokeWidth="1.4"
                      />
                      <path
                        d={`M ${z.x + 92} ${z.y + z.h} A 22 22 0 0 0 ${z.x + 70} ${z.y + z.h - 22}`}
                        fill="none"
                        stroke="#4f46e5"
                        strokeWidth="1.4"
                      />
                    </g>
                  )}

                  <text
                    x={z.x + z.w / 2}
                    y={z.id === 'entrance' ? z.y + 68 : z.y + z.h / 2 - 3}
                    textAnchor="middle"
                    fontSize={z.w < 115 ? '9.5' : '11'}
                    fontWeight="700"
                    fill="#0f172a"
                  >
                    {z.title.length > 26 ? z.title.slice(0, 24) + '…' : z.title}
                  </text>
                  <text
                    x={z.x + z.w / 2}
                    y={z.id === 'entrance' ? z.y + 82 : z.y + z.h / 2 + 12}
                    textAnchor="middle"
                    fontSize="8.5"
                    fill="#64748b"
                  >
                    {z.location}
                  </text>
                </g>
              );
            })}

            <text x="782" y="186" fontSize="11" fontWeight="800" fill="#1e293b">
              DDC FLOOR GUIDE
            </text>
            <line x1="782" y1="194" x2="968" y2="194" stroke="#cbd5e1" strokeWidth="1" />
            {DDC_SECTIONS.map((sec, idx) => {
              const ly = 212 + idx * 28;
              const isSelected = activeId === sec.code;
              return (
                <g
                  key={`leg-${sec.code}`}
                  onClick={() => handleZoneClick(sec.code, true)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x="778"
                    y={ly - 12}
                    width="196"
                    height="22"
                    rx="4"
                    fill={isSelected ? '#e0e7ff' : 'transparent'}
                  />
                  <rect x="783" y={ly - 7} width="12" height="12" rx="2.5" fill={sec.shelf} stroke={sec.stroke} strokeWidth="1" />
                  <text x="802" y={ly + 3} fontSize="9.5" fontWeight={isSelected ? '700' : '500'} fill="#1e293b">
                    {sec.title}
                  </text>
                </g>
              );
            })}

            <g transform="translate(782, 512)">
              <rect x="0" y="10" width="32" height="5" fill="#334155" />
              <rect x="32" y="10" width="32" height="5" fill="#cbd5e1" stroke="#334155" strokeWidth="0.6" />
              <rect x="64" y="10" width="32" height="5" fill="#334155" />
              <text x="0" y="28" fontSize="8.5" fill="#475569">0</text>
              <text x="45" y="28" fontSize="8.5" fill="#475569">5</text>
              <text x="86" y="28" fontSize="8.5" fill="#475569">10 m</text>
              <g transform="translate(158, 12)">
                <circle cx="0" cy="0" r="14" fill="#ffffff" stroke="#475569" strokeWidth="1.2" />
                <polygon points="0,-11 4,0 0,-3 -4,0" fill="#dc2626" />
                <polygon points="0,11 4,0 0,3 -4,0" fill="#475569" />
                <text x="0" y="-17" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#1e293b">N</text>
              </g>
            </g>
          </svg>
        </div>

        <div
          style={{
            background: '#f8fafc',
            border: '1px solid var(--border-light)',
            borderRadius: '0.75rem',
            padding: '1.15rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
            <div>
              <span
                className="badge badge-info"
                style={{ fontSize: '0.72rem', marginBottom: '0.4rem' }}
              >
                {activeDdc ? `DDC ${activeDdc.code}` : 'Library Facility'}
              </span>
              <h4 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-main)' }}>
                {activeZone.title}
              </h4>
              {activeZone.sinhala && (
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                  {activeZone.sinhala}
                </p>
              )}
            </div>
            <MapPin size={20} color="var(--primary)" style={{ flexShrink: 0, marginTop: '0.2rem' }} />
          </div>

          <div
            style={{
              fontSize: '0.825rem',
              color: '#334155',
              background: '#ffffff',
              border: '1px solid var(--border-light)',
              borderRadius: '0.5rem',
              padding: '0.65rem 0.75rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <Layers size={15} color="var(--primary)" />
            <span>
              <strong>Location:</strong> {activeZone.location}
            </span>
          </div>

          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
            {activeZone.description}
          </p>

          {activeDdc && (
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '0.6rem',
                }}
              >
                <div style={{ background: '#ffffff', border: '1px solid var(--border-light)', borderRadius: '0.5rem', padding: '0.65rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--primary)' }}>
                    {activeBooks.length}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Titles in Bay</div>
                </div>
                <div style={{ background: '#ffffff', border: '1px solid var(--border-light)', borderRadius: '0.5rem', padding: '0.65rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--success)' }}>
                    {activeBooks.reduce((sum, b) => sum + (b.availableCopies || 0), 0)}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Available Copies</div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.45rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <BookOpen size={14} /> Books in this Section
                </div>
                <div
                  style={{
                    maxHeight: '190px',
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.4rem',
                  }}
                >
                  {activeBooks.length > 0 ? (
                    activeBooks.map((b) => (
                      <div
                        key={b.id}
                        style={{
                          background: '#ffffff',
                          border: '1px solid var(--border-light)',
                          borderRadius: '0.45rem',
                          padding: '0.5rem 0.65rem',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '0.5rem',
                          fontSize: '0.8rem',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {b.title}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {b.author?.name || 'Unknown Author'}
                          </div>
                        </div>
                        <span
                          className={`badge ${(b.availableCopies || 0) > 0 ? 'badge-success' : 'badge-danger'}`}
                          style={{ fontSize: '0.7rem', flexShrink: 0 }}
                        >
                          {b.availableCopies ?? 0} avail
                        </span>
                      </div>
                    ))
                  ) : (
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No books cataloged in this section yet.</p>
                  )}
                </div>
              </div>

              {onSelectCategory && (
                <button
                  type="button"
                  onClick={() =>
                    onSelectCategory(selectedCategoryCode === activeDdc.code ? null : activeDdc.code)
                  }
                  className="btn-primary"
                  style={{
                    width: '100%',
                    padding: '0.6rem 1rem',
                    fontSize: '0.85rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                  }}
                >
                  <CheckCircle2 size={15} />
                  {selectedCategoryCode === activeDdc.code
                    ? `Showing DDC ${activeDdc.code} (Click to Clear)`
                    : `Filter Catalog to DDC ${activeDdc.code}`}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default LibraryInteriorMap;
