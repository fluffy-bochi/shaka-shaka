import React from 'react';
import { createRoot } from 'react-dom/client';
import PetCursor from './PetCursor';
import Interactive from './Interactive';
import PostForm from './PostForm';
import { CardPage } from './craneResult';
import './app.css';

// /?post はスマホの投稿画面（展示のQRコードから開く）
const isPost = new URLSearchParams(location.search).has('post');
// /?card=… はクレーンゲームの記念写真（結果画面のQRコードから開く）
const card = new URLSearchParams(location.search).get('card');
if (isPost || card) document.body.classList.add('post-page');
createRoot(document.getElementById('root')).render(card ? <CardPage data={card} /> : isPost ? <PostForm /> : <><Interactive /><PetCursor /></>); // 展示: カーソルの場所の輪・やるきーぬをなでる
