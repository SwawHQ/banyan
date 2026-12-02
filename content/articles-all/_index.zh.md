---
# 在第一列导航中显示此首页直属子栏目；weight 决定顺序。
title: 文章 - 全部
description: 浏览近期更新的文章，或进入归档查找更早的文章。
weight: 30
layout: page-collection-directory-all

params:
  # icon: {text: "A"} #替换此栏目的默认文件夹图标。
  # aggregate 汇总此栏目下的文章和 _map.toml 引用，并去除重复项。
  aggregate: /articles
  # 可选 Lastmod 范围：包含起点，不包含终点；子栏目示例见安装说明。
  # time_range: {start: "2000-01-01", end: "2005-02-01"}
  slots: [breadcrumb] #breadcrumb：面包屑列；meta：文章元信息、章节目录和 BlogPosting；[]：全部关闭。
---
