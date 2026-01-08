/**
 * 설정 프로파일 관리 컴포넌트
 *
 * - 프로파일 목록 표시
 * - 프로파일 생성/수정/삭제
 * - 프로파일 내보내기/가져오기
 */

import React, { useState, useRef } from 'react';
import {
  Save, Upload, Download, Trash2, Copy, Plus, X,
  Check, Settings, ChevronRight, FileJson
} from 'lucide-react';
import { useSettingsProfiles } from '../../contexts/SettingsContext';
import { SettingsProfile } from '../../types/settings';

interface ProfileManagerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProfileManager: React.FC<ProfileManagerProps> = ({ isOpen, onClose }) => {
  const {
    profiles,
    activeProfileId,
    setActiveProfile,
    createProfile,
    saveProfile,
    deleteProfile,
    duplicateProfile,
    exportProfile,
    importProfile
  } = useSettingsProfiles();

  const [isCreating, setIsCreating] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileDesc, setNewProfileDesc] = useState('');
  const [editingProfile, setEditingProfile] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleCreate = () => {
    if (!newProfileName.trim()) return;

    createProfile(newProfileName.trim(), newProfileDesc.trim() || undefined);
    setNewProfileName('');
    setNewProfileDesc('');
    setIsCreating(false);
  };

  const handleActivate = (profileId: string) => {
    if (activeProfileId === profileId) {
      setActiveProfile(null);
    } else {
      setActiveProfile(profileId);
    }
  };

  const handleDuplicate = (profileId: string) => {
    const original = profiles.find(p => p.id === profileId);
    if (!original) return;

    duplicateProfile(profileId, `${original.name} (복사본)`);
  };

  const handleExport = (profileId: string) => {
    const json = exportProfile(profileId);
    if (!json) return;

    const profile = profiles.find(p => p.id === profileId);
    const filename = `${profile?.name || 'profile'}.json`;

    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const json = event.target?.result as string;
      importProfile(json);
    };
    reader.readAsText(file);

    // 파일 입력 초기화
    e.target.value = '';
  };

  const handleStartEdit = (profile: SettingsProfile) => {
    setEditingProfile(profile.id);
    setEditName(profile.name);
    setEditDesc(profile.description || '');
  };

  const handleSaveEdit = () => {
    if (!editingProfile) return;

    const profile = profiles.find(p => p.id === editingProfile);
    if (!profile) return;

    saveProfile({
      ...profile,
      name: editName.trim() || profile.name,
      description: editDesc.trim() || undefined
    });

    setEditingProfile(null);
  };

  const handleDelete = (profileId: string) => {
    const profile = profiles.find(p => p.id === profileId);
    if (!profile) return;

    if (confirm(`"${profile.name}" 프로파일을 삭제하시겠습니까?`)) {
      deleteProfile(profileId);
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal profile-manager-modal" onClick={e => e.stopPropagation()}>
        {/* 헤더 */}
        <div className="modal-header">
          <h2><Settings size={20} /> 설정 프로파일</h2>
          <button className="btn-icon" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* 콘텐츠 */}
        <div className="modal-content">
          {/* 현재 활성 프로파일 */}
          <div className="profile-active-section">
            <div className="profile-active-label">현재 프로파일</div>
            <div className="profile-active-name">
              {activeProfileId
                ? profiles.find(p => p.id === activeProfileId)?.name || '기본 설정'
                : '기본 설정'}
            </div>
          </div>

          {/* 프로파일 목록 */}
          <div className="profile-list">
            {/* 기본 설정 */}
            <div
              className={`profile-item ${!activeProfileId ? 'active' : ''}`}
              onClick={() => setActiveProfile(null)}
            >
              <div className="profile-icon default">
                <Settings size={18} />
              </div>
              <div className="profile-info">
                <div className="profile-name">기본 설정</div>
                <div className="profile-desc">시스템 기본값</div>
              </div>
              <div className="profile-actions">
                {!activeProfileId && (
                  <span className="profile-badge active">
                    <Check size={12} /> 활성
                  </span>
                )}
              </div>
            </div>

            {/* 사용자 프로파일 */}
            {profiles.map(profile => (
              <div
                key={profile.id}
                className={`profile-item ${activeProfileId === profile.id ? 'active' : ''}`}
              >
                {editingProfile === profile.id ? (
                  // 편집 모드
                  <div className="profile-edit-form">
                    <input
                      type="text"
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      placeholder="프로파일 이름"
                      autoFocus
                    />
                    <input
                      type="text"
                      value={editDesc}
                      onChange={e => setEditDesc(e.target.value)}
                      placeholder="설명 (선택사항)"
                    />
                    <div className="profile-edit-actions">
                      <button
                        className="btn btn-sm btn-ghost"
                        onClick={() => setEditingProfile(null)}
                      >
                        취소
                      </button>
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={handleSaveEdit}
                      >
                        <Check size={12} /> 저장
                      </button>
                    </div>
                  </div>
                ) : (
                  // 일반 모드
                  <>
                    <div
                      className="profile-icon"
                      onClick={() => handleActivate(profile.id)}
                    >
                      {profile.icon || '⚙️'}
                    </div>
                    <div
                      className="profile-info"
                      onClick={() => handleActivate(profile.id)}
                    >
                      <div className="profile-name">{profile.name}</div>
                      <div className="profile-desc">
                        {profile.description || formatDate(profile.updatedAt)}
                      </div>
                    </div>
                    <div className="profile-actions">
                      {activeProfileId === profile.id && (
                        <span className="profile-badge active">
                          <Check size={12} /> 활성
                        </span>
                      )}
                      <button
                        className="btn-icon sm"
                        onClick={() => handleStartEdit(profile)}
                        title="수정"
                      >
                        <Settings size={14} />
                      </button>
                      <button
                        className="btn-icon sm"
                        onClick={() => handleDuplicate(profile.id)}
                        title="복제"
                      >
                        <Copy size={14} />
                      </button>
                      <button
                        className="btn-icon sm"
                        onClick={() => handleExport(profile.id)}
                        title="내보내기"
                      >
                        <Download size={14} />
                      </button>
                      {!profile.meta.isBuiltIn && (
                        <button
                          className="btn-icon sm danger"
                          onClick={() => handleDelete(profile.id)}
                          title="삭제"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            ))}

            {/* 새 프로파일 생성 */}
            {isCreating ? (
              <div className="profile-item creating">
                <div className="profile-create-form">
                  <input
                    type="text"
                    value={newProfileName}
                    onChange={e => setNewProfileName(e.target.value)}
                    placeholder="새 프로파일 이름"
                    autoFocus
                    onKeyDown={e => e.key === 'Enter' && handleCreate()}
                  />
                  <input
                    type="text"
                    value={newProfileDesc}
                    onChange={e => setNewProfileDesc(e.target.value)}
                    placeholder="설명 (선택사항)"
                  />
                  <div className="profile-create-actions">
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => setIsCreating(false)}
                    >
                      취소
                    </button>
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={handleCreate}
                      disabled={!newProfileName.trim()}
                    >
                      <Plus size={12} /> 생성
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                className="profile-add-btn"
                onClick={() => setIsCreating(true)}
              >
                <Plus size={16} />
                새 프로파일 만들기
              </button>
            )}
          </div>
        </div>

        {/* 푸터 */}
        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={handleImportClick}>
            <Upload size={14} /> 가져오기
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
          <button className="btn btn-primary" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProfileManager;
