import PullRefresh from './PullRefresh';

export default function MobileAdminLayout({ children }: { children: React.ReactNode }) {
  return (<>{children}<PullRefresh /></>);
}
