/**
 * GuideModal - 사용 가이드 모달
 *
 * API 키 발급 방법 및 프로그램 사용법 안내
 */

import { useState } from 'react';
import {
  X, BookOpen, Wand2, Cpu, Headphones, Lightbulb,
  ChevronRight, ExternalLink, AlertCircle, Sparkles, Zap, Activity, Download
} from 'lucide-react';

interface GuideModalProps {
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ onClose }) => {
  const [activeTab, setActiveTab] = useState<'usage' | 'gemini' | 'elevenlabs'>('usage');

  return (
    <div className="modal-overlay guide-modal-overlay" onClick={onClose}>
      <div className="modal guide-modal" onClick={e => e.stopPropagation()}>
        {/* 헤더 */}
        <div className="modal-header guide-header">
          <div className="guide-title">
            <div className="guide-icon">
              <BookOpen size={24} />
            </div>
            <div>
              <h2>사용 가이드</h2>
              <p>Ganasu Studio 완벽 가이드</p>
            </div>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* 탭 네비게이션 */}
        <div className="guide-tabs">
          <button
            className={`guide-tab ${activeTab === 'usage' ? 'active blue' : ''}`}
            onClick={() => setActiveTab('usage')}
          >
            <Wand2 size={16} /> 프로그램 사용법
          </button>
          <button
            className={`guide-tab ${activeTab === 'gemini' ? 'active green' : ''}`}
            onClick={() => setActiveTab('gemini')}
          >
            <Cpu size={16} /> Gemini API 키 발급
          </button>
          <button
            className={`guide-tab ${activeTab === 'elevenlabs' ? 'active purple' : ''}`}
            onClick={() => setActiveTab('elevenlabs')}
          >
            <Headphones size={16} /> ElevenLabs 키 발급
          </button>
        </div>

        {/* 콘텐츠 */}
        <div className="guide-content">
          {activeTab === 'usage' && (
            <div className="guide-section">
              {/* 소개 */}
              <div className="guide-intro blue">
                <Lightbulb size={20} />
                <div>
                  <h3>Ganasu Studio란?</h3>
                  <p>AI 기반 영상 제작 도구입니다. 대본만 입력하면 <span className="highlight-blue">Gemini AI</span>가 장면을 분석하고, 이미지를 생성합니다. <span className="highlight-purple">ElevenLabs</span>로 자연스러운 음성을 합성하여 완성된 영상을 만들어 드립니다.</p>
                </div>
              </div>

              {/* Steps */}
              <div className="guide-step">
                <div className="step-number red">1</div>
                <div className="step-content">
                  <h4>API 키 설정하기</h4>
                  <div className="step-cards">
                    <div className="step-card">
                      <div className="step-card-header">
                        <Cpu size={14} className="green" /> Gemini API Key
                      </div>
                      <p>상단 헤더의 첫 번째 입력창에 Gemini API 키를 입력합니다.</p>
                    </div>
                    <div className="step-card">
                      <div className="step-card-header">
                        <Headphones size={14} className="purple" /> ElevenLabs API Key
                      </div>
                      <p>두 번째 입력창에 ElevenLabs 키를 입력하고 ⚡ 버튼으로 연동 확인합니다.</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number orange">2</div>
                <div className="step-content">
                  <h4>대본 입력하기</h4>
                  <div className="step-card">
                    <p>좌측 사이드바의 대본 입력창에 영상으로 만들 내용을 입력합니다.</p>
                    <div className="code-example">"오늘은 인공지능의 역사에 대해 알아보겠습니다..."</div>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number yellow">3</div>
                <div className="step-content">
                  <h4>스타일 선택하기</h4>
                  <div className="step-card">
                    <p>11개의 기본 프리셋 중 원하는 스타일을 선택하세요.</p>
                    <div className="style-examples">
                      <span>🎨 화이트 스틱맨</span>
                      <span>🌸 지브리 애니메이션</span>
                      <span>🎬 픽사 3D</span>
                      <span>📱 웹툰 스타일</span>
                    </div>
                    <p className="tip">💡 커스텀 스타일도 추가할 수 있습니다!</p>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number blue">4</div>
                <div className="step-content">
                  <h4>AI 제작 시작</h4>
                  <div className="step-card">
                    <p><span className="badge red"><Activity size={12} /> AI 제작</span> 버튼을 클릭하면:</p>
                    <ol className="step-list">
                      <li><ChevronRight size={14} className="blue" /> 대본을 분석하여 씬별로 분할합니다</li>
                      <li><ChevronRight size={14} className="green" /> 각 씬의 이미지를 생성합니다</li>
                      <li><ChevronRight size={14} className="purple" /> 자막별 음성(TTS)을 합성합니다</li>
                    </ol>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number green">5</div>
                <div className="step-content">
                  <h4>영상 내보내기</h4>
                  <div className="step-card">
                    <p>모든 씬이 완료되면 <span className="badge green"><Download size={12} /> 영상 내보내기</span> 버튼으로 MP4 파일을 저장합니다.</p>
                  </div>
                </div>
              </div>

              {/* Tips */}
              <div className="guide-intro yellow">
                <Sparkles size={20} />
                <div>
                  <h3>💡 Pro Tips</h3>
                  <ul className="tip-list">
                    <li>원하지 않는 씬은 체크박스를 해제하면 제외됩니다</li>
                    <li>스타일 프롬프트는 영어로 작성하면 더 좋은 결과가 나옵니다</li>
                    <li>API 키는 자동 저장되어 다음에도 유지됩니다</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'gemini' && (
            <div className="guide-section">
              <div className="guide-intro green">
                <Cpu size={20} />
                <div>
                  <h3>Google Gemini API란?</h3>
                  <p>Google의 최신 AI 모델입니다. <span className="highlight-green">대본 분석</span>, <span className="highlight-blue">이미지 생성</span>에 사용됩니다.</p>
                </div>
              </div>

              <a href="https://www.notion.so/AI-API-2d763122518481ba9670ed3178bb1655" target="_blank" rel="noopener noreferrer" className="guide-link-card">
                <div className="link-icon">📘</div>
                <div>
                  <h4>Gemini API 키 발급 상세 가이드</h4>
                  <p>Notion에서 스크린샷과 함께 자세한 설명 보기 →</p>
                </div>
                <ExternalLink size={16} />
              </a>

              <div className="guide-step">
                <div className="step-number green">1</div>
                <div className="step-content">
                  <h4>Google AI Studio 접속</h4>
                  <div className="step-card">
                    <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" className="btn btn-success">
                      <ExternalLink size={14} /> Google AI Studio 열기
                    </a>
                    <p className="note">* Google 계정으로 로그인이 필요합니다</p>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number green">2</div>
                <div className="step-content">
                  <h4>API 키 생성하기</h4>
                  <div className="step-card">
                    <ol className="step-list">
                      <li>"Create API key" 버튼을 클릭합니다</li>
                      <li>새 프로젝트를 만들거나 기존 프로젝트를 선택합니다</li>
                      <li>생성된 API 키를 복사합니다 (AIza...로 시작)</li>
                    </ol>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number green">3</div>
                <div className="step-content">
                  <h4>프로그램에 입력하기</h4>
                  <div className="step-card">
                    <p>복사한 API 키를 프로그램 상단의 <span className="highlight-green">Gemini API Key</span> 입력창에 붙여넣습니다.</p>
                    <p className="tip">✅ 입력하면 자동으로 저장됩니다!</p>
                  </div>
                </div>
              </div>

              <div className="guide-intro red">
                <AlertCircle size={20} />
                <div>
                  <h3>⚠️ 주의사항</h3>
                  <ul className="tip-list">
                    <li>API 키는 <strong>절대 타인과 공유하지 마세요</strong></li>
                    <li>결제 활성화 후 모든 요청이 과금됩니다</li>
                    <li>Cloud Console에서 예산 알림 설정 권장</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'elevenlabs' && (
            <div className="guide-section">
              <div className="guide-intro purple">
                <Headphones size={20} />
                <div>
                  <h3>ElevenLabs란?</h3>
                  <p>세계 최고 수준의 <span className="highlight-purple">AI 음성 합성(TTS)</span> 서비스입니다. 자연스러운 한국어 음성으로 자막을 읽어줍니다. 무료 플랜으로 매월 10,000자까지 사용 가능!</p>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number purple">1</div>
                <div className="step-content">
                  <h4>ElevenLabs 가입하기</h4>
                  <div className="step-card">
                    <a href="https://elevenlabs.io/sign-up" target="_blank" rel="noopener noreferrer" className="btn btn-purple">
                      <ExternalLink size={14} /> ElevenLabs 가입하기
                    </a>
                    <p className="note">* Google 계정으로 간편 가입 가능</p>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number purple">2</div>
                <div className="step-content">
                  <h4>API 키 발급받기</h4>
                  <div className="step-card">
                    <ol className="step-list">
                      <li>로그인 후 우측 상단 프로필 → "Profile + API key"</li>
                      <li>"xi-api-key"를 복사합니다</li>
                    </ol>
                    <a href="https://elevenlabs.io/app/settings/api-keys" target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                      <ExternalLink size={14} /> API 키 페이지 바로가기
                    </a>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number purple">3</div>
                <div className="step-content">
                  <h4>연동 테스트하기</h4>
                  <div className="step-card">
                    <p>복사한 키를 입력 후 <span className="badge purple"><Zap size={12} /></span> 버튼을 클릭하여 연동을 확인합니다.</p>
                    <p className="tip">✅ 초록색 아이콘이 되면 성공!</p>
                  </div>
                </div>
              </div>

              <div className="guide-intro blue">
                <Sparkles size={20} />
                <div>
                  <h3>💡 무료 플랜 정보</h3>
                  <ul className="tip-list">
                    <li>매월 <strong>10,000자</strong> 무료 제공</li>
                    <li>약 10~15분 분량의 영상 제작 가능</li>
                    <li>다음 달에 자동 리셋됩니다</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default GuideModal;
