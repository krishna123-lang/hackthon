import ChatbotPanel from '../components/ChatbotPanel';
import { useAccessibility } from '../components/AccessibilityProvider';

export default function ChatbotPage() {
    const { t } = useAccessibility();

    return (
        <div className="max-w-4xl mx-auto">
            <div className="stat-card mb-6">
                <h2 className="text-2xl font-bold text-text-primary">{t('precautionChatbotTitle')}</h2>
                <p className="text-text-secondary mt-2">
                    {t('precautionChatbotSubtitle')}
                </p>
            </div>

            <ChatbotPanel className="w-full" listHeightClass="max-h-[520px]" />
        </div>
    );
}
