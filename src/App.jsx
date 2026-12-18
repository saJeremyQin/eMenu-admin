// src/App.jsx
import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Authenticator, useAuthenticator } from '@aws-amplify/ui-react'; // this includes hostedui and auth
import '@aws-amplify/ui-react/styles.css'; // Amplify UI 的基础样式

import LayoutLogin from './components/LayoutLogin/LayoutLogin';
import LayoutStandard from './components/LayoutStandard/LayoutStandard'; // 原 Layout 重命名
import LayoutPublic from './components/LayoutPublic/LayoutPublic';
import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchUser, selectUserLoading } from './store/userSlice';
import { fetchRestaurant, selectHasRestaurant, selectRestaurantLoading, selectRestaurantLoaded } from './store/restaurantSlice';
import LoadingOverlay from './components/LoadingOverlay/LoadingOverlay';
import { useNavigate } from 'react-router-dom';

import HomePage from './pages/HomePage/HomePage';
import WaitersPage from './pages/WaitersPage/WaitersPage';
// Dish management pages
import DishTypesPage from './pages/DishTypesPage/DishTypesPage';
import DishesPage from './pages/DishesPage/DishesPage';
import CreateRestaurant from './pages/CreateRestaurant/CreateRestaurant';
import RestaurantInfo from './pages/RestaurantInfo/RestaurantInfo';
import SubscriptionPlan from './pages/SubscriptionPlan/SubscriptionPlan';
import WaiterRegister from './pages/WaiterRegister/WaiterRegister';
import SettingsPage from './pages/SettingsPage/SettingsPage';
import RestaurantGuard from './components/guards/RestaurantGuard';
import NoRestaurantGuard from './components/guards/NoRestaurantGuard';
import PermissionGuard from './components/guards/PermissionGuard';

const AuthLayoutManager = () => {
  const { authStatus } = useAuthenticator(context => [context.authStatus]);

  // 根据认证状态选择渲染的布局
  const isAuthenticated = authStatus === 'authenticated';

  const dispatch = useDispatch();
  const navigate = useNavigate();
  const hasRestaurant = useSelector(selectHasRestaurant);
  const userLoading = useSelector(selectUserLoading);
  const restaurantLoading = useSelector(selectRestaurantLoading);
  const restaurantLoaded = useSelector(selectRestaurantLoaded);
  const [showInitOverlay, setShowInitOverlay] = React.useState(false);

  useEffect(() => {
    if(!isAuthenticated) return
    const init = async () => {
      try {
        await dispatch(fetchUser()).unwrap();
      } catch {
        // ignore
      }
      try {
        await dispatch(fetchRestaurant()).unwrap();
        // console.log('fetchRestaurant result:', restaurant);
        // if (typeof window !== 'undefined' && window.__APP_STORE__) {
        //   console.log('store.restaurant after fetchRestaurant:', window.__APP_STORE__.getState().restaurant);
        // }
      } catch {
        // ignore
      }
    };
    init();
  }, [dispatch, isAuthenticated]);

  useEffect(() => {
    // 如果没有餐厅，跳转到创建页面（注意：NoRestaurantGuard 也会控制路由）
    if (isAuthenticated && hasRestaurant === false) {
      navigate('/restaurant/create');
    }
  }, [isAuthenticated, hasRestaurant, navigate]);
  // compute if either fetch is in progress or we haven't loaded restaurant yet
  const initInProgress = userLoading || restaurantLoading || restaurantLoaded === null;

  // Show overlay exactly when init is in progress (no artificial delay)
  React.useEffect(() => {
    setShowInitOverlay(!!initInProgress);
  }, [initInProgress]);

  // compute if either fetch is in progress or we haven't loaded restaurant yet

  return (
    <> {/* 使用 React Fragment 包裹，因为这里是子组件的根 */}
      {/* Show global loading overlay during initialization. We add a tiny minimum display time
          so users can notice it even if backend responses are very quick. */}
      {showInitOverlay && <LoadingOverlay label="Loading..." />}
      
      <Routes>
        {/* Public routes - accessible regardless of auth status */}
        <Route path="/waiter-register" element={
          <LayoutPublic>
            <WaiterRegister />
          </LayoutPublic>
        } />

        {isAuthenticated ? (
          // 已登录用户看到的布局
          <>
            <Route path="/" element={<LayoutStandard><HomePage /></LayoutStandard>} />
            {/** Dish management should require an existing restaurant */}
            <Route element={<RestaurantGuard />}>
              <Route path="/dishTypes" element={<LayoutStandard><DishTypesPage /></LayoutStandard>} />
              <Route path="/dishes" element={<LayoutStandard><DishesPage /></LayoutStandard>} />
            </Route>
            
            {/* Waiters page - only for OWNER */}
            <Route path="/waiters" element={
              <LayoutStandard>
                <PermissionGuard permission="viewWaitersPage">
                  <WaitersPage />
                </PermissionGuard>
              </LayoutStandard>
            } />

            {/* Restaurant routes */}
            {/* Only allow create when user has NO restaurant */}
            <Route element={<NoRestaurantGuard />}> 
              <Route path="/restaurant/create" element={<LayoutStandard><CreateRestaurant /></LayoutStandard>} />
            </Route>

            {/* Require existing restaurant for the following */}
            <Route element={<RestaurantGuard />}> 
              <Route path="/restaurant/info" element={<LayoutStandard><RestaurantInfo /></LayoutStandard>} />
              
              {/* Subscription plan - only for OWNER */}
              <Route path="/restaurant/subscriptionplan" element={
                <LayoutStandard>
                  <PermissionGuard permission="viewSubscriptionPlan">
                    <SubscriptionPlan />
                  </PermissionGuard>
                </LayoutStandard>
              } />

              {/* Settings (kitchen printer) - only for OWNER */}
              <Route path="/settings" element={
                <LayoutStandard>
                  <PermissionGuard permission="viewSettings">
                    <SettingsPage />
                  </PermissionGuard>
                </LayoutStandard>
              } />
            </Route>

            {/* 如果用户已登录，再次访问 /auth 应该重定向或显示主页 */}
            <Route path="/auth" element={<LayoutStandard><HomePage /></LayoutStandard>} />
          </>
        ) : (
          // 未登录用户看到的布局
          <>
            {/* 其它未认证可访问的公开页面 */}
            <Route path="/" element={<LayoutLogin />} /> {/* 确保根路径也显示登录布局 */}
            <Route path="/auth" element={<LayoutLogin />} />
          </>
        )}
      </Routes>
    </>
  );
};

function App() {
  // 确保所有样式文件都已在 main.jsx 中导入，或者在 App.jsx 中通过 <style> 标签注入
  // 最佳实践是在 main.jsx 中导入所有 SCSS 文件
  return (
    <Router>
      <Authenticator.Provider> {/* Provider 放在这里，作为 AuthLayoutManager 的父级 */}
        <AuthLayoutManager /> {/* 在 Provider 内部渲染管理布局的组件 */}
      </Authenticator.Provider>
    </Router>
  );
}

export default App;