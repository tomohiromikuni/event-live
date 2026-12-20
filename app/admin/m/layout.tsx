import PullRefresh from '@/components/PullRefresh';
import { APP_VERSION } from '@/lib/version';

export default function MobileAdminLayout({ children }: { children: React.ReactNode }) {
  return (<>{children}<p className="am-verfoot">イベナウ！ v{APP_VERSION}</p><PullRefresh /></>);
}
