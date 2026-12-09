import React from 'react';
import { Navigate } from 'react-router-dom';

/** @deprecated 개요 탭 제거 — 실행 과제로 통합 */
export const MboOverviewView: React.FC = () => (
  <Navigate to="/workspace/mbo/projects" replace />
);
